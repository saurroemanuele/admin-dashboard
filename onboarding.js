// Sezione "Onboarding" (view `onboarding`, perm `reports`; cambiare e mettere online con `reports_decide`).
// 21 dic 2026, Emanuele: «rendiamo tutto dinamico anche nel pannello admin» (funnel delle domande, cosa rispondono, dove si
// fermano, test A/B). La sera stessa, rifatta più semplice («tante scritte inutili», «molto complessa tutta la scheda»):
// una pagina sola per fase, senza schede.
//  - In alto le fasi, una riga su quando parte, poi le risposte più scelte: una riga per domanda e una colonna per percorso online
//    (A e B accanto, «=» se vince la stessa, riga blu se cambia). Sotto, i tre numeri del percorso aperto (iniziano, finiscono,
//    pagano o restano).
//  - A sinistra le domande: quante persone la vedono e quante si fermano lì. Tocchi una domanda: le sue risposte (un tocco su
//    una risposta filtra tutta la pagina, al massimo 8 filtri) e le risposte scritte in «Altro». «Modifica» apre la domanda al
//    posto dell'elenco; le opzioni rare stanno chiuse in «Altre opzioni» e «Altre lingue».
//  - A destra l'onboarding vero di Studio a grandezza reale (onboarding/anteprima.html, copia identica di
//    docs/studio/js/onboarding.js e css/onboarding.css di vodcut-aggiornamenti) che riceve la bozza mentre scrivi;
//    «Computer» lo apre a tutto schermo.
//  - Menu «⋯»: Test A/B (quote, note, risultati, «Tieni solo questa»), Impostazioni della fase, Versioni, Nuova fase,
//    Scarica CSV, Scarta le modifiche.
// Dati: migrazione 20261221120000_studio_onboarding di VODcut (contratto tools/onboarding/CONTRATTO.md). Rotte `onboarding`
// (CACHE_PASS), `onboarding_stats` (sempre dal server, vedi ask()), `onboarding_rows` (CACHE_PASS), `onboarding_save` (op draft con `base`,
// errore draft_changed; discard; restore), `onboarding_publish`. I gruppi sotto le 5 persone arrivano coperti (null = «<5»).
// Testi delle persone e del database: sempre con el() (nodi di testo).
(function () {
  'use strict';

  const VIEW = 'onboarding';
  const MIG = '20261221120000_studio_onboarding.sql';
  const MIN = 5;
  const MEDIA_BASE = 'https://noonframe.com/studio/media/';
  const PV_SRC = '/onboarding/anteprima.html?v=4';
  const QUANDO = [['primo_accesso', 'Al primo accesso'], ['primo_pagamento', 'Dopo il primo pagamento'], ['primo_abbonamento', 'Dopo il primo abbonamento'],
    ['prima_generazione', 'Dopo la prima generazione'], ['disdetta', 'Quando disdice l’abbonamento']];
  // una riga sotto le fasi: quando parte, detto come lo vede la persona
  const WHEN = {
    primo_accesso: 'La vede chi entra in Studio per la prima volta',
    primo_pagamento: 'La vede chi torna in Studio dopo aver pagato la prima volta, con un piano o una ricarica',
    primo_abbonamento: 'La vede chi torna in Studio dopo il primo abbonamento',
    prima_generazione: 'La vede chi ha appena fatto la sua prima generazione',
    disdetta: 'La vede chi disdice l’abbonamento',
  };
  const PUBBLICO = [['tutti', 'Tutti'], ['gratis', 'Solo chi non ha un piano'], ['abbonati', 'Solo gli abbonati'], ['paganti', 'Chi ha pagato almeno una volta']];
  const LANGS = [['en', 'Inglese'], ['fr', 'Francese'], ['de', 'Tedesco'], ['pt', 'Portoghese'], ['es', 'Spagnolo']];
  const PV_LANGS = [['it', 'Italiano'], ['en', 'Inglese'], ['fr', 'Francese'], ['de', 'Tedesco'], ['pt', 'Portoghese'], ['es', 'Spagnolo']];
  const MEDIA = [['hw-samurai', 'Samurai sotto la pioggia'], ['hw-drago', 'Drago sopra la città'], ['hw-eroe', 'Eroe che atterra'], ['hw-auto', 'Auto nel deserto'],
    ['creator', 'Creator alla scrivania'], ['contest', 'Trofeo sul palco'], ['n-discord', 'Concerto']];
  const IDS = ['A', 'B', 'C', 'D'];
  const PLUS = 'M12 5v14M5 12h14';
  const DOTS = 'M5 12h.01M12 12h.01M19 12h.01';
  const BACK = 'M15 18l-6-6 6-6';
  const UP = 'M18 15l-6-6-6 6';
  const DOWN = 'M6 9l6 6 6-6';
  const FULLI = 'M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3';

  const pref = (k, d) => { try { const v = localStorage.getItem('nf.admin.ob.' + k); return v == null ? d : v; } catch (e) { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem('nf.admin.ob.' + k, v); } catch (e) { /* */ } };
  try { localStorage.removeItem('nf.admin.ob.tab'); localStorage.removeItem('nf.admin.ob.pvdev'); } catch (e) { /* schede di prima */ }
  const O = S.ob = {
    d: null, off: false, err: '', draft: null, base: '', problems: [], dirty: false, saving: false, savingP: null, again: false, saveErr: '', conflict: false, saveT: 0,
    fase: pref('fase', ''), vid: {}, sel: {}, edit: null, det: {},
    days: 30, filters: [], pvlang: 'it', trlang: 'en', tab: pref('vista', 'domande'), pp: null, ppFlow: '', ppErr: '', ppOff: false, ppN: 40, ppOpen: new Set(),
  };
  const NEW = new WeakSet();   // scelte aggiunte adesso: il loro codice segue il testo finché la pagina resta aperta

  // ------------------------------------------------------------------ utilità
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // JSON con le chiavi in ordine: il database riordina le chiavi, il confronto bozza/online non deve vederlo come una modifica
  const stab = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v));
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const pc = (a, b, d = 0) => (a == null || !b ? '–' : (a / b * 100).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%');
  const isOff = (e) => /unknown_fn/.test(String((e && e.message) || ''));
  const isConflict = (e) => /draft_changed/.test(String((e && e.message) || ''));
  const canEdit = () => CAN('reports_decide');
  const label = (arr, k) => (arr.find((x) => x[0] === k) || [k, k])[1];
  const vals = (a) => (a == null ? [] : Array.isArray(a.v) ? a.v : [a.v]);
  const passWith = (c, ans) => !c || vals(ans[c.q]).some((v) => (c.in || []).includes(v));
  const slug = (t, max = 32) => (String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, max) || 'scelta');
  const noQ = (t) => String(t || '').replace(/\?\s*$/, '');
  const ico = (d, size, sw) => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: String(size || 14), height: String(size || 14), fill: 'none', stroke: 'currentColor', 'stroke-width': String(sw || 2), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };
  const hint = (...k) => el('p', { class: 'ob-hint' }, ...k);
  const offBox = () => el('div', { class: 'ob-empty' }, el('b', null, 'Manca un passo sul database'),
    el('span', null, 'Emanuele lancia dall’editor SQL di Supabase la migrazione ', el('code', null, MIG), ' (repo VODcut): poi la pagina si accende da sola.'));
  function seg(list, cur, set, aria, cls) {
    return el('div', { class: 'seg' + (cls ? ' ' + cls : ''), role: 'group', 'aria-label': aria },
      ...list.map(([k, l, extra]) => el('button', { type: 'button', 'aria-pressed': String(cur === k), onclick: () => { if (cur !== k) set(k); } }, l, extra != null && extra !== '' ? el('i', null, extra) : null)));
  }
  function tgl(on, text, small, onclick) {
    return el('button', { class: 'tgl ob-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!on), onclick },
      el('span', null, text, small ? el('small', null, small) : null), el('i'));
  }
  function field(lbl, input) { return el('label', { class: 'ob-fld' }, el('span', null, lbl), input); }
  function inp(value, maxlength, oninput, extra) { return el('input', Object.assign({ class: 'search ob-in', type: 'text', value: value == null ? '' : String(value), maxlength: String(maxlength), oninput }, extra || {})); }
  // sezione che si apre e si chiude e resta come l'hai lasciata mentre l'editor si ridisegna
  function det(key, title, extra, kids, cls) {
    const d = el('details', { class: 'ob-det' + (cls ? ' ' + cls : '') }, el('summary', null, el('span', null, title), extra ? el('span', { class: 'ob-sum' }, extra) : null), el('div', { class: 'ob-detb' }, ...kids));
    if (O.det[key]) d.open = true;
    d.addEventListener('toggle', () => { O.det[key] = d.open; });
    return d;
  }
  // finestra del pannello: titolo in alto, pulsanti in basso
  function win(lbl, onClose) {
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); if (onClose) onClose(); };
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) close(); };
    document.addEventListener('keydown', esc);
    const box = el('div', { class: 'modal ob-win', role: 'dialog', 'aria-modal': 'true', 'aria-label': lbl });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const top = (title) => el('div', { class: 'row ob-win-h' }, el('h2', { class: 'grow' }, title), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    const foot = (...b) => el('div', { class: 'row ob-wf' }, ...b);
    return { box, close, top, foot };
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
  const outOf = (f) => (f && ['primo_pagamento', 'primo_abbonamento'].includes(f.quando) ? { k: 'stay', s: 'restano', l: 'restano dopo 30 giorni', h: 'Restano' } : { k: 'pay', s: 'pagano', l: 'pagano in 30 giorni', h: 'Pagano' });
  // i numeri valgono per la variante aperta quando online ce n'è più di una; una variante solo nella bozza non ha numeri
  const varOnline = () => !!VO();
  const statVar = () => { const fo = FO(), v = V(); return fo && v && (fo.varianti || []).length > 1 ? v.id : ''; };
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
    return names.length ? names.join(', ') : 'scegli le risposte';
  }
  // una domanda per codice: nella versione online, poi nella bozza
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
      out.push([s, 't', 'Risposta', s.t]);
      if (s.altro) out.push([s, 'altro', 'Campo di «' + s.t + '»', s.altro]);
      if (s.vis && s.vis.cap) out.push([s.vis, 'cap', 'Modello di «' + s.t + '»', s.vis.cap]);
      if (s.vis && s.vis.p) out.push([s.vis, 'p', 'Prompt di «' + s.t + '»', s.vis.p]);
    });
    if (d.vis && d.vis.cap) out.push([d.vis, 'cap', 'Modello a destra', d.vis.cap]);
    if (d.vis && d.vis.p) out.push([d.vis, 'p', 'Prompt a destra', d.vis.p]);
    return out;
  }
  function trFine(fi) {
    const out = [[fi, 'titolo', 'Titolo', fi.titolo]];
    if (fi.base) out.push([fi, 'base', 'Frase', fi.base]);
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

  // ------------------------------------------------------------------ traduzioni con l'AI (funzione `trend`, op texts_translate, solo il proprietario)
  // Riempie solo quello che manca o che è rimasto indietro: le traduzioni fatte a mano non si toccano. `get` ridà l'elenco dei testi
  // (come trFields) anche alla fine, perché mentre l'AI lavora la bozza può cambiare.
  const trPhase = (f) => ((f && f.varianti) || []).flatMap((v) => v.domande.flatMap(trFields).concat(v.fine ? trFine(v.fine) : []));
  const trAll = () => keys().flatMap((k) => trPhase(fasi()[k]));
  const trTodo = (list) => [...new Set(list.filter(([n, f, , it]) => String(it || '').trim() && LANGS.some(([l]) => trState(n, f, it, l) !== 'ok')).map((x) => x[3]))];
  const TRERR = { auth: 'Accesso scaduto: rientra nel pannello.', no_perm: 'Le traduzioni con l’AI le fa partire solo il proprietario.', too_long: 'Un testo è troppo lungo.', net: 'Non riesco a raggiungere il server. Riprova.' };
  async function trCall(texts, again) {
    let res;
    try { res = await sb.functions.invoke('trend', { body: { op: 'texts_translate', texts } }); } catch (e) { throw new Error('net'); }
    if (!res.error) return res.data.i18n;
    let code = '';
    try { code = String((await res.error.context.json()).error || ''); } catch (e) { /* risposta senza JSON */ }
    if (gateOf(code) && !again && await reauth(gateOf(code))) return trCall(texts, true);
    throw new Error(gateOf(code) ? 'auth' : code);
  }
  async function trFill(get) {
    const todo = trTodo(get()); if (!todo.length) return true;
    const parts = []; for (let i = 0; i < todo.length; i += 25) parts.push(todo.slice(i, i + 25));
    const got = new Map(); let err = '';
    const one = async (t) => { const r = await trCall(t.map((x) => x.trim())); t.forEach((x, i) => got.set(x, (l) => r[l][i])); };
    // la prima da sola: se serve il codice a 6 cifre si chiede una volta
    try { await one(parts[0]); await Promise.all(parts.slice(1).map((t) => one(t).catch((e) => { err = err || e.message; }))); } catch (e) { err = e.message; }
    get().forEach(([n, f, , it]) => { const tr = got.get(it); if (tr) LANGS.forEach(([l]) => { if (trState(n, f, it, l) !== 'ok') trSet(n, f, it, l, tr(l)); }); });
    if (got.size) touch();
    if (err) toast(TRERR[err] || 'La traduzione non è riuscita. Riprova tra poco.');
    return !err;
  }
  function trBtn(get, done) {
    if (!canEdit() || !trTodo(get()).length) return '';
    const b = el('button', { class: 'btn sm ob-trb', type: 'button', onclick: async () => { b.disabled = true; b.textContent = 'Traduco…'; await trFill(get); done(); } }, 'Traduci con l’AI');
    return b;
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
        if (!va) { out.push(n + ': nuovo percorso ' + vb.id); return; }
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
      av.forEach((va) => { if (!bv.find((x) => x.id === va.id)) out.push(n + ': tolto il percorso ' + va.id); });
    }
    for (const k of Object.keys(A)) if (!B[k]) out.push('Tolta la fase «' + (A[k].nome || k) + '»');
    return out;
  }
  // il pallino «cambiata» solo quando c'è già una versione online (prima tutto sarebbe «cambiato»)
  const qChanged = (d) => { if (!O.d || !O.d.online) return false; const vo = VO(); const o = vo && vo.domande.find((x) => x.id === d.id); return !o || stab(o) !== stab(d); };
  const fineChanged = () => { if (!O.d || !O.d.online) return false; const vo = VO(), v = V(); return !vo || stab(vo.fine) !== stab(v.fine); };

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
    const sv = statVar(); if (sv) a.variant = sv;
    if (O.filters.length) a.filters = O.filters.map((f) => ({ q: f.q, v: f.v }));
    return a;
  };
  // I numeri arrivano sempre dal server, mai dalla copia salvata nel browser: qui si confrontano due percorsi, e se uno dei due numeri è di
  // qualche ora prima sembra che la metà delle persone manchi. L'ultima risposta resta in memoria: si disegna subito, la nuova segue.
  const MEM = new Map();   // richiesta → { v: numeri, at: quando, err, p: richiesta in corso }
  const statOf = (a) => MEM.get(JSON.stringify(a)) || {};
  function ask(a) {
    const k = JSON.stringify(a), c = MEM.get(k) || {};
    MEM.set(k, c);
    if (c.p) return c.p;
    FRESH++;   // app.js lo guarda appena parte la chiamata: acceso, la copia salvata si salta
    const p = sql('onboarding_stats', a);
    FRESH--;
    c.p = p.then((v) => { c.v = v || {}; c.at = Date.now(); c.err = ''; }, (e) => { if (isOff(e)) O.off = true; c.err = explain(e); }).then(() => { c.p = null; });
    return c.p;
  }
  // quello che è a schermo: una richiesta per percorso online (il riquadro in cima) più i numeri del percorso aperto con i suoi filtri
  const colArgs = () => { const vs = (FO() || {}).varianti || []; return vs.map((v) => Object.assign({ flow: O.fase, days: O.days }, vs.length > 1 ? { variant: v.id } : null)); };
  const wanted = () => [...new Map(colArgs().concat(FO() && varOnline() ? [statArgs()] : []).map((a) => [JSON.stringify(a), a])).values()];
  const fetchStats = () => Promise.all(wanted().map(ask));
  const unasked = () => wanted().some((a) => { const c = statOf(a); return !c.v && !c.p && !c.err; });   // fase o percorso aperto cambiati da una finestra
  const due = (c) => !!c.p && (!c.v || Date.now() - c.at > 60e3);   // in arrivo: a schermo resta quello di prima, più chiaro
  const lost = (c) => !!c.err && !(Date.now() - c.at < 90e3);        // il server non risponde da un po': i numeri vecchi si dicono vecchi
  // si ridisegna solo se cambia qualcosa. `auto`: il giro da solo, che non tocca niente finché non arrivano i numeri nuovi
  async function refreshStats(auto) {
    const l = wanted(), p = Promise.all(l.map(ask));
    if (!auto) paintStats();
    const sig = () => JSON.stringify(l.map((a) => { const c = statOf(a); return [c.v && Object.assign({}, c.v, { at: 0 }), due(c), lost(c)]; })), was = sig();
    await p;
    if (was !== sig() || document.querySelector('.ob .ob-busy')) paintStats();
  }
  // da soli ogni 30 secondi, e subito quando si torna sulla pagina
  const statsLive = () => S.view === VIEW && document.visibilityState === 'visible' && !!CMP && CMP.isConnected && !!FO();
  setInterval(() => { if (statsLive()) refreshStats(true); }, 30e3);
  document.addEventListener('visibilitychange', () => { if (statsLive()) refreshStats(wanted().every((a) => Date.now() - (statOf(a).at || 0) < 60e3)); });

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
  let MAIN = null, STATE = null, SLOT = null, BODY = null, TOP = null, CMP = null, NUMS = null, LEFT = null, PV = null, QE = null, PAINTED = '';
  let PVF = null, PVB = null, pvRO = null, pvT = 0, FULL = null, MENU = null, MENUB = null;
  const frames = new Map();       // cornici dell'anteprima → pronta
  const lastSent = new WeakMap(); // cornice → ultimo messaggio (un aggiornamento dei dati uguale non la riporta all'inizio)
  function paint(main) {
    if (main) MAIN = main;
    if (S.view !== VIEW || !MAIN) return;
    // dati ricaricati: niente anteprima rifatta (si ricaricherebbe) né campo in cui si scrive perso
    if (PAINTED && PAINTED === O.fase && BODY && MAIN.contains(BODY) && LEFT && LEFT.isConnected && O.draft && !O.off && F()) {
      paintState(); paintSlot(); paintTop(); paintCmp(); paintNums(); paintLeft(); schedulePv();
      return;
    }
    STATE = el('div', { class: 'ob-state' });
    SLOT = el('div', { class: 'ob-slot' });
    BODY = el('div', { class: 'body ob' });
    rc(MAIN, head('Onboarding', STATE), el('div', { class: 'ob-main' }, SLOT, BODY));
    paintState(); paintSlot(); paintBody();
  }
  function paintBody() {
    PAINTED = ''; TOP = CMP = NUMS = LEFT = PV = QE = null;
    if (pvRO) { pvRO.disconnect(); pvRO = null; }
    if (O.err && !O.d) { rc(BODY, el('div', { class: 'ob-wrap' }, el('div', { class: 'err' }, O.err))); return; }
    if (O.off) { rc(BODY, el('div', { class: 'ob-wrap' }, offBox())); return; }
    if (!O.d || !O.draft) { rc(BODY, el('div', { class: 'loading' }, 'Caricamento…')); return; }
    if (!F()) { rc(BODY, el('div', { class: 'ob-wrap' }, el('div', { class: 'ob-empty' }, el('b', null, 'Nessuna fase nella bozza')))); return; }
    TOP = el('div', { class: 'ob-top' });
    CMP = el('div', { class: 'ob-cmp', role: 'table', 'aria-label': 'Risposte più scelte' });
    NUMS = el('div', { class: 'ob-nums' });
    LEFT = el('div', { class: 'ob-left' });
    PV = el('aside', { class: 'ob-pv', 'aria-label': 'Anteprima' });
    rc(BODY, el('div', { class: 'ob-wrap' }, TOP, CMP, NUMS, el('div', { class: 'ob-grid' }, LEFT, PV)));
    PAINTED = O.fase;
    paintTop(); paintCmp(); paintNums(); paintLeft(true); buildPv();
  }
  function paintState() {
    if (!STATE || !STATE.isConnected) return;
    if (!O.d || !O.draft || O.off) { rc(STATE); return; }
    const ch = changes(), parts = [];
    if (O.saveErr) parts.push(el('button', { class: 'btn sm bad', type: 'button', title: O.saveErr, onclick: () => saveNow() }, 'Non salvata · riprova'));
    else if (O.saving) parts.push(el('span', { class: 'ob-sv', 'aria-live': 'polite' }, 'Salvo…'));
    if (O.problems.length) parts.push(el('button', { class: 'btn sm ob-probs', type: 'button', onclick: openProblems }, O.problems.length + ' da sistemare'));
    if (ch.length) {
      parts.push(el('span', { class: 'ob-sv' }, el('i', { class: 'ob-dot' }), ch.length === 1 ? '1 modifica' : ch.length + ' modifiche'));
      if (canEdit()) parts.push(el('button', { class: 'btn sm primary', type: 'button', onclick: publish }, 'Metti online'));
    } else parts.push(el('span', { class: 'ob-sv' }, O.d.version ? 'Online · v' + O.d.version : 'Mai online'));
    MENUB = el('button', { class: 'btn sm ob-more', type: 'button', 'aria-label': 'Altro', 'aria-haspopup': 'menu', 'aria-expanded': String(!!MENU), onclick: (e) => openMenu(e.currentTarget) }, ico(DOTS, 18, 3));
    parts.push(MENUB);
    rc(STATE, ...parts);
  }
  function paintSlot() {
    if (!SLOT || !SLOT.isConnected) return;
    if (!O.conflict) { rc(SLOT); return; }
    rc(SLOT, el('div', { class: 'ob-conf', role: 'alert' },
      el('span', null, 'La bozza è cambiata da un’altra scheda: le tue ultime modifiche non sono salvate.'),
      el('button', { class: 'btn sm', type: 'button', onclick: reloadDraft }, 'Ricarica la bozza'),
      canEdit() ? el('button', { class: 'btn sm primary', type: 'button', onclick: keepMine }, 'Tieni la mia') : null));
  }
  async function reloadDraft() {
    clearTimeout(O.saveT); O.dirty = false; O.conflict = false; O.saveErr = '';
    await fetchCfg(); O.edit = null; PAINTED = ''; paint();
  }
  async function keepMine() {
    try { const d = await sql('onboarding', {}); O.base = d.base; if (O.d) { O.d.online = d.online; O.d.version = d.version; O.d.versions = d.versions; } }
    catch (e) { toast(explain(e)); return; }
    O.conflict = false; O.dirty = true; paintSlot();
    if (await saveNow()) toast('Bozza salvata con le tue modifiche');
  }

  // fasi, quando parte, periodo
  function paintTop() {
    if (!TOP || !TOP.isConnected) return;
    const f = F(); if (!f) return;
    const runs = (O.d && O.d.runs) || {}, fo = FO();
    // il numero accanto alla fase (ultimi 30 giorni) si legge con la configurazione: qui non resta indietro rispetto ai percorsi sotto
    const sum = O.days === 30 ? colArgs().reduce((t, a) => t + (((statOf(a).v || {}).kpi || {}).n || 0), 0) : 0;
    const ph = seg(keys().map((k) => {
      const x = fasi()[k], r = runs[k] || {}, n = k === O.fase && sum > (r.n || 0) ? sum : r.n;
      return [k, x.nome || k, x.attiva === false ? 'spenta' : n ? num(n) : n === null ? '<5' : ''];
    }), O.fase, pickFase, 'Fasi', 'ob-phases');
    const right = fo ? seg([[7, '7 giorni'], [30, '30 giorni'], [90, '90 giorni']], O.days, (d) => { O.days = d; refreshStats(); }, 'Periodo', 'ob-days')
      : O.d.version ? el('span', { class: 'ob-sv' }, 'Non ancora online') : null;
    const when = [WHEN[f.quando] || label(QUANDO, f.quando)];
    if (f.pubblico && f.pubblico !== 'tutti') when.push(label(PUBBLICO, f.pubblico).toLowerCase());
    if (f.attiva === false) when.push('spenta');
    rc(TOP, el('div', { class: 'ob-topr' }, ph, el('span', { class: 'ob-sp' }), right), el('p', { class: 'ob-when' }, when.join(' · ')));
  }
  // ------------------------------------------------------------------ in cima: le risposte più scelte, una colonna per percorso online
  // Una riga per domanda, uguale = la stessa risposta è la più scelta in tutti i percorsi. Sempre tutte le persone del periodo: i filtri
  // dell'elenco cambiano i numeri sotto, non questo riquadro.
  // le domande in un elenco solo: quelle di tutti i percorsi una volta, quelle di un percorso solo al loro posto (dopo quelle di A)
  function rowsOf(vs) {
    const ids = [];
    vs.forEach((v) => { let at = ids.length; active(v).reverse().forEach((d) => { const i = ids.indexOf(d.id); if (i < 0) ids.splice(at, 0, d.id); else at = i; }); });
    return ids;
  }
  // il testo di una risposta: dalla domanda di quel percorso, poi dagli altri e dalla bozza; di una risposta tolta resta il codice, leggibile
  function textOf(d, k) {
    const twins = [FO(), F()].flatMap((f) => ((f && f.varianti) || []).flatMap((v) => v.domande.filter((x) => x.id === d.id)));
    const s = [d, ...twins].flatMap((x) => x.scelte || []).find((o) => o.v === k);
    if (s) return s.t;
    const t = String(k).replace(/_+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1);
  }
  // cosa hanno scelto a una domanda in un percorso, dalla più scelta. null dal server = da 1 a 4 persone: c'è, ma non si sa quante
  function picksOf(d, st) {
    const x = ((st && st.funnel) || {})[d.id], A = ((st && st.answers) || {})[d.id] || {};
    if (!x || x.answered === 0) return { list: [], win: [] };
    const at = (k) => { const i = (d.scelte || []).findIndex((o) => o.v === k); return i < 0 ? 99 : i; };
    const all = Object.keys(A).map((k) => ({ k, n: A[k].n })).sort((a, b) => (b.n || 0) - (a.n || 0) || at(a.k) - at(b.k));
    const top = x.answered == null || !all.length ? null : all[0].n;
    return { tot: x.answered, list: all, few: top == null, win: top == null ? [] : all.filter((o) => o.n === top).map((o) => o.k) };
  }
  function paintCmp() {
    if (!CMP || !CMP.isConnected) return;
    const fo = FO(), vs = (fo && fo.varianti) || [], cs = colArgs().map(statOf), many = vs.length > 1;
    CMP.hidden = !vs.length;
    CMP.classList.toggle('ob-busy', cs.some(due));
    if (!vs.length) { rc(CMP); return; }
    if (CMP.firstChild && cs.some((c) => due(c) && !c.v)) return;
    CMP.style.setProperty('--n', String(vs.length));
    CMP.classList.toggle('many', vs.length > 2);
    let same = 0, diff = 0, some = false;
    const rows = rowsOf(vs).map((id) => {
      const ds = vs.map((v) => active(v).find((d) => d.id === id) || null), ps = ds.map((d, i) => (d ? picksOf(d, cs[i].v) : null));
      // si confrontano i percorsi con abbastanza risposte; a pari merito vale quella che è prima anche negli altri
      const has = ps.filter(Boolean), won = has.filter((p) => p.win.length), known = won.length > 1;
      const both = known ? won[0].win.find((k) => won.every((p) => p.win.includes(k))) : undefined;
      if (known) { if (both === undefined) diff++; else same++; }
      if (has.some((p) => p.list.length)) some = true;
      const over = won.some((p) => p.list.length > 1 && p.list[0].n + p.list[1].n > p.tot);   // 80% e 41%: senza una parola sembra uno sbaglio
      const titles = new Map();   // testo → percorsi che la scrivono così
      ds.forEach((d, i) => { if (d) titles.set(askedOf(d), (titles.get(askedOf(d)) || []).concat(vs[i].id)); });
      return el('div', { class: 'ob-cr' + (known ? both === undefined ? ' diff' : ' same' : ''), role: 'row' },
        el('div', { class: 'ob-cq', role: 'rowheader' }, ...[...titles].map(([t, ids]) => (titles.size < 2 ? t : el('span', null, el('b', null, ids.join(' ')), t))),
          over ? el('small', null, 'Più risposte a testa') : null),
        ...ps.map((p, i) => el('div', { class: 'ob-cc', role: 'cell', 'data-v': vs[i].id },
          known && i === 1 && vs.length === 2 ? el('i', { class: 'ob-ce', role: 'img', 'aria-label': both === undefined ? 'Diverse' : 'Uguali', title: both === undefined ? 'Diverse' : 'Uguali' }, both === undefined ? '≠' : '=') : null,
          ...(p ? cellOf(ds[i], p, both) : [el('span', { class: 'ob-c0' }, 'Non c’è')]))));
    });
    const Ks = cs.map((c) => (c.v && c.v.kpi) || null), n = (K) => (!K ? '–' : K.n == null ? '<5 persone' : num(K.n) + (K.n === 1 ? ' persona' : ' persone'));
    const bad = cs.filter(lost), at = Math.min(...bad.map((c) => c.at || 0));
    const say = [same ? same + (same === 1 ? ' uguale' : ' uguali') : '', diff ? diff + (diff === 1 ? ' diversa' : ' diverse') : ''].filter(Boolean).join(' · ');
    const nil = cs.every((c) => !c.v && c.err);   // non è arrivato niente: resta la riga con «Riprova», senza un muro di trattini
    const none = Ks.every((K) => K && K.n === 0) ? 'Ancora nessuno' : Ks.every(Boolean) && !some ? 'Ancora nessuna risposta' : '';
    rc(CMP, el('div', { class: 'ob-cr ob-ch', role: 'row' },
      el('div', { class: 'ob-cq', role: 'columnheader' }, el('b', null, 'Risposte più scelte'),
        bad.length ? el('small', { class: 'bad' }, at ? 'Ferme alle ' + new Date(at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : 'I numeri non arrivano', ' ', el('button', { class: 'ob-lnk', type: 'button', onclick: () => refreshStats() }, 'Riprova'))
          : say ? el('small', null, say) : null),
      ...vs.map((v, i) => el('div', { class: 'ob-cc', role: 'columnheader' }, many ? el('b', null, 'Percorso ' + v.id) : null, el('small', null, n(Ks[i]))))),
    ...(nil ? [] : none ? [el('div', { class: 'ob-cv', role: 'row' }, el('span', { role: 'cell' }, none))] : rows));
  }
  const askedOf = (d) => String(d.titolo || '').replace(/[,\s]*\{nome\}/g, '') || 'Senza titolo';
  // la più scelta grande, la seconda sotto. Un gruppo sotto le 5 persone arriva coperto: chi è seconda non si sa, e non si scrive
  function cellOf(d, p, first) {
    const line = (cls, o) => el('div', { class: cls, title: num(o.n) + ' persone su ' + num(p.tot) }, el('b', null, pc(o.n, p.tot)), ' ', el('span', null, textOf(d, o.k)));
    if (!p.list.length) return [el('span', { class: 'ob-c0' }, '–')];
    if (p.few) return [el('span', { class: 'ob-c0' }, 'Poche risposte')];
    const l = first === undefined ? p.list : p.list.slice().sort((a, b) => (b.k === first) - (a.k === first));
    return [line('ob-c1', l[0]), l[1] && l[1].n ? line('ob-c2', l[1]) : null];
  }

  // riquadro, numeri ed elenco dopo che i numeri sono cambiati: chi sta scrivendo una domanda o guarda le persone non perde niente
  function paintStats() {
    if (S.view !== VIEW) return;
    still(TOP, paintTop); still(CMP, paintCmp); still(NUMS, paintNums);
    if (!O.edit && O.tab !== 'persone') still(LEFT, paintLeft);
  }
  // ridisegna un pezzo lasciando il fuoco sullo stesso pulsante (contato fra quelli uguali)
  function still(box, draw) {
    const a = document.activeElement, twins = () => [...box.querySelectorAll(a.tagName)].filter((x) => x.className === a.className);
    const i = box && a && box.contains(a) ? twins().indexOf(a) : -1;
    draw();
    const b = i < 0 || a.isConnected ? null : twins()[i];
    if (b) b.focus({ preventScroll: true });
  }

  // i tre numeri del percorso aperto e i filtri
  function paintNums() {
    if (!NUMS || !NUMS.isConnected) return;
    const fo = FO(), v = V(), on = !!fo && varOnline(), c = on ? statOf(statArgs()) : {};
    if (unasked()) setTimeout(refreshStats, 0);
    NUMS.classList.toggle('ob-busy', due(c));
    NUMS.hidden = !fo;
    if (!fo) { rc(NUMS); return; }
    if (!on) { rc(NUMS, el('p', { class: 'ob-when' }, 'La ' + v.id + ' non è ancora online: i numeri arrivano quando la metti online.')); return; }
    if (NUMS.firstChild && due(c) && !c.v) return;
    const cell = (b, s) => el('div', { class: 'ob-num' }, el('b', null, b), el('span', null, s));
    const K = (c.v && c.v.kpi) || { n: 0 }, n = K.n, OUT = outOf(fo);
    const share = (x) => (n == null || !n ? '–' : x == null ? '<5' : pc(x, n));
    const chips = O.filters.map((f, i) => {
      const q = findQ(f.q), o = q && (q.scelte || []).find((x) => x.v === f.v);
      return el('span', { class: 'ob-fchip', title: (q ? noQ(q.titolo) : f.q) + ': ' + (o ? o.t : f.v) }, 'Solo ' + (o ? o.t : f.v),
        el('button', { type: 'button', 'aria-label': 'Togli il filtro', onclick: () => { O.filters.splice(i, 1); refreshStats(); } }, '×'));
    });
    const box = chips.length ? el('div', { class: 'ob-fchips' }, ...chips) : null;
    // un errore solo di questi filtri si dice qui; se non arriva niente lo dice già il riquadro in cima
    if (c.err && !c.v && !colArgs().some((a) => statOf(a).err)) { rc(NUMS, el('div', { class: 'err' }, c.err), box); return; }
    rc(NUMS, cell(!c.v ? '–' : n == null ? '<5' : num(n), fo.varianti.length > 1 ? 'iniziano il percorso ' + v.id : 'iniziano'), cell(share(K.done), 'finiscono'), cell(share(K[OUT.k]), OUT.l), box);
  }

  // ------------------------------------------------------------------ colonna di sinistra: domande oppure modifica
  function paintLeft(force) {
    if (!LEFT || !LEFT.isConnected) return;
    // mentre scrivi in un campo della modifica, un aggiornamento dei dati non la ridisegna
    if (!force && O.edit && QE && QE.contains(document.activeElement)) return;
    if (O.edit && O.edit !== '__fine' && !dq(O.edit)) O.edit = null;
    const c = FO() && varOnline() ? statOf(statArgs()) : {}, wait = due(c) && !O.edit && O.tab !== 'persone';
    LEFT.classList.toggle('ob-busy', wait);
    if (!force && wait && !c.v && LEFT.firstChild) return;
    if (O.edit) { QE = editor(); rc(LEFT, QE); return; }
    QE = null;
    const people = O.tab === 'persone';
    rc(LEFT, seg([['domande', 'Domande'], ['persone', 'Persone', O.pp && O.ppFlow === O.fase && O.pp.total ? num(O.pp.total) : '']], people ? 'persone' : 'domande', (t) => { O.tab = t; setPref('vista', t); paintLeft(true); }, 'Cosa vedere', 'ob-tabs'),
      ...(people ? peopleParts() : listParts()));
  }

  // ------------------------------------------------------------------ persone: un giro per riga, il più recente in cima, aggiornato ogni 10 secondi
  // Nome ed email arrivano solo se il server li manda (permesso sugli utenti e giri dopo `onboarding_nomi`): altrimenti un numero.
  let ppBusy = false;
  async function fetchPeople() {
    if (ppBusy) return;
    ppBusy = true; const flow = O.fase, had = O.ppFlow === flow ? JSON.stringify((O.pp || {}).people) : null;
    try {
      const d = await sql('onboarding_rows', { op: 'people', flow, limit: O.ppN });
      O.ppOff = !Array.isArray(d.people); O.pp = O.ppOff ? null : d; O.ppErr = '';
    } catch (e) { O.ppErr = explain(e); if (O.ppFlow !== flow) O.pp = null; }
    O.ppFlow = flow; ppBusy = false;
    if (flow !== O.fase) return fetchPeople();
    if (S.view === VIEW && O.tab === 'persone' && !O.edit && (had === null || had !== JSON.stringify((O.pp || {}).people) || O.ppErr)) paintLeft();
  }
  const peopleOn = () => S.view === VIEW && O.tab === 'persone' && !O.edit && !O.ppOff && LEFT && LEFT.isConnected;
  setInterval(() => { if (peopleOn() && document.visibilityState === 'visible') fetchPeople(); }, 10e3);
  const DEV = { pc: 'Computer', tablet: 'Tablet', tel: 'Telefono' };
  const ansText = (a) => (a.skip ? 'Saltata' : a.wait ? 'Non ha risposto' : a.v.join(', ') + (a.other ? ': ' + a.other : ''));
  function peopleParts() {
    if (O.ppOff) return [el('div', { class: 'ob-empty' }, el('b', null, 'Elenco non ancora attivo'), hint('Manca il file SQL 16.'))];
    if (O.ppFlow !== O.fase || (!O.pp && !O.ppErr)) { fetchPeople(); return [el('div', { class: 'loading' }, 'Caricamento…')]; }
    if (!O.pp) return [el('div', { class: 'err' }, O.ppErr)];
    const list = O.pp.people, tot = O.pp.total;
    if (!list.length) return [el('div', { class: 'ob-empty' }, el('b', null, 'Ancora nessuno'), hint('Chi inizia le domande compare qui da solo.'))];
    return [el('div', { class: 'ob-list ob-pl' }, ...list.map((x, i) => {
      const open = O.ppOpen.has(x.id), w = x.who, given = x.answers.filter((a) => !a.wait && !a.skip), now = !x.done && Date.now() - Date.parse(x.last) < 3 * 60e3;
      const last = x.answers[x.answers.length - 1];
      const name = w ? w.name || w.email : 'Persona ' + num(tot - i);
      const state = x.done ? 'Ha finito' : now ? 'Sta rispondendo' : 'Si è fermata a «' + noQ(last ? last.t || last.q : 'inizio') + '»';
      const toggle = () => { if (open) O.ppOpen.delete(x.id); else O.ppOpen.add(x.id); paintLeft(true); const b = LEFT.querySelector('[data-pp="' + x.id + '"]'); if (b) b.focus({ preventScroll: true }); };
      return el('div', { class: 'ob-p' + (open ? ' on' : '') },
        el('button', { class: 'ob-pb', type: 'button', 'data-pp': x.id, 'aria-expanded': String(open), onclick: toggle },
          el('span', { class: 'ob-pt' }, el('b', null, name), x.team ? el('small', null, 'team') : null, el('span', { class: 'ob-sp' }), el('small', null, when(x.at))),
          el('span', { class: 'ob-ps' + (x.done ? ' ok' : now ? ' now' : '') }, state),
          open || !given.length ? null : el('span', { class: 'ob-pa' }, given.map(ansText).join(' · '))),
        open ? el('div', { class: 'ob-pd' },
          el('dl', null, ...x.answers.flatMap((a) => [el('dt', null, String(a.t || a.q).replace(/[,\s]*\{nome\}/g, '')), el('dd', { class: a.skip || a.wait ? 'no' : '' }, ansText(a))])),
          el('p', { class: 'ob-hint' }, [w ? w.email : null, DEV[x.device], label(PV_LANGS, x.lang), x.ms ? 'in ' + (x.ms < 90e3 ? Math.round(x.ms / 1000) + ' secondi' : Math.round(x.ms / 60e3) + ' minuti') : null, x.ref ? 'dal link di ' + x.ref : null, x.variant ? 'percorso ' + x.variant : null].filter(Boolean).join(' · ')),
          w && CAN('users') ? el('button', { class: 'btn sm', type: 'button', onclick: () => openUser(w.id) }, 'Apri la scheda') : null) : null);
    })), tot > list.length ? el('button', { class: 'btn sm ob-pmore', type: 'button', disabled: O.ppN >= 200, onclick: () => { O.ppN = Math.min(200, O.ppN + 40); O.ppFlow = ''; fetchPeople(); } }, O.ppN >= 200 ? 'Vedi le ultime 200' : 'Mostra altre') : null].filter(Boolean);
  }

  function listParts() {
    const f = F(), v = V(), vs = f.varianti || [], ed = canEdit();
    const sel = curSel(), st = (FO() && varOnline() && statOf(statArgs()).v) || null, fun = (st && st.funnel) || {}, K = (st && st.kpi) || {};
    const top = Math.max(1, K.n || 0, ...Object.values(fun).map((x) => x.seen || 0));
    const out = [];
    // test A/B: le varianti sopra l'elenco; con una sola, il pulsante per provarne un'altra
    if (vs.length > 1 || ed) {
      out.push(el('div', { class: 'ob-vrow' },
        vs.length > 1 ? seg(vs.map((x) => [x.id, x.id, (x.quota ?? 0) + '%']), v.id, pickVar, 'Test A/B', 'ob-vseg') : null,
        el('button', { class: 'btn sm ghost', type: 'button', onclick: openAB }, vs.length > 1 ? null : ico(PLUS), 'Test A/B')));
    }
    const [mn, mx] = pathRange(v), nA = active(v).length;
    const rows = [el('div', { class: 'ob-lh' }, el('span'), el('span', null, nA + (nA === 1 ? ' domanda' : ' domande') + (nA ? ' · ne vede ' + (mn === mx ? mn : mn + '–' + mx) : '')),
      st ? el('span', { class: 'ob-c' }, 'Persone') : null, st ? el('span', { class: 'ob-c' }, 'Si fermano') : null)];
    let k = 0;
    v.domande.forEach((d) => {
      const on = d.attiva !== false, isSel = d.id === sel, x = fun[d.id];
      if (on) k++;
      const sub = [];
      if (d.mostra) sub.push('Solo se ' + noQ((v.domande.find((q) => q.id === d.mostra.q) || { titolo: '?' }).titolo) + ': ' + condText(d.mostra, v));
      if (!on) sub.push('Spenta');
      const stop = x && x.seen ? (x.out == null ? null : x.out / x.seen) : undefined;
      const rb = el('button', { class: 'ob-rb', type: 'button', 'aria-current': String(isSel), onclick: () => pickQ(d.id), ondblclick: () => openEdit(d.id) },
        el('span', { class: 'ob-k' }, on ? String(k) : '–'),
        el('span', { class: 'ob-t' },
          el('span', { class: 'ob-tt' }, el('span', null, d.titolo || 'Senza titolo'), qChanged(d) ? el('i', { class: 'ob-dot', title: 'Cambiata, non ancora online' }) : null),
          sub.length ? el('span', { class: 'ob-ts' }, sub.join(' · ')) : null,
          st ? el('span', { class: 'ob-tr' }, el('i', { style: 'width:' + (x && x.seen ? Math.min(100, x.seen / top * 100) : 0).toFixed(1) + '%' })) : null),
        st ? el('span', { class: 'ob-c' }, !x ? '–' : x.seen == null ? '<5' : num(x.seen)) : null,
        st ? el('span', { class: 'ob-c' + (stop >= 0.05 ? ' ob-bad' : '') }, !x || !x.seen ? '–' : stop == null ? '<5' : pc(x.out, x.seen)) : null);
      rows.push(el('div', { class: 'ob-r' + (isSel ? ' on' : '') + (on ? '' : ' off') }, rb,
        el('button', { class: 'ob-mod', type: 'button', onclick: () => openEdit(d.id) }, ed ? 'Modifica' : 'Apri')));
      if (isSel && st && x) rows.push(expand(d, x, st));
    });
    if (ed) rows.push(el('button', { class: 'ob-add', type: 'button', onclick: addQ, disabled: v.domande.length >= 12 }, ico(PLUS), 'Aggiungi domanda'));
    rows.push(el('div', { class: 'ob-sep' }));
    const isF = sel === '__fine';
    rows.push(el('div', { class: 'ob-r' + (isF ? ' on' : '') },
      el('button', { class: 'ob-rb', type: 'button', 'aria-current': String(isF), onclick: () => pickQ('__fine'), ondblclick: () => openEdit('__fine') },
        el('span', { class: 'ob-k' }, '✓'),
        el('span', { class: 'ob-t' }, el('span', { class: 'ob-tt' }, el('span', null, 'Fine'), fineChanged() ? el('i', { class: 'ob-dot', title: 'Cambiata, non ancora online' }) : null),
          el('span', { class: 'ob-ts' }, (v.fine && v.fine.titolo) || '')),
        st ? el('span', { class: 'ob-c' }, K.done == null ? '<5' : num(K.done)) : null, st ? el('span', { class: 'ob-c' }) : null),
      el('button', { class: 'ob-mod', type: 'button', onclick: () => openEdit('__fine') }, ed ? 'Modifica' : 'Apri')));
    out.push(el('div', { class: 'ob-list' + (st ? '' : ' nost') }, ...rows));
    if (mx > 8) out.push(el('div', { class: 'ob-warn' }, 'Qualcuno vede ' + mx + ' domande: la tua regola è massimo 8.'));
    return out;
  }
  // risposte della domanda aperta: un tocco su una risposta filtra tutta la pagina
  function expand(d, x, st) {
    const A = (st.answers && st.answers[d.id]) || {}, OUT = outOf(FO());
    const codes = (d.scelte || []).filter((o) => o.attiva !== false).map((o) => [o.v, o.t]);
    Object.keys(A).forEach((v) => { if (!codes.some((c) => c[0] === v)) codes.push([v, v]); });
    const rows = codes.map(([v, t]) => {
      const a = A[v] || { n: 0 }, c = a.n, on = O.filters.some((f) => f.q === d.id && f.v === v);
      const w = c == null || !x.answered ? 0 : Math.min(100, c / x.answered * 100);
      return el('button', { class: 'ob-ar', type: 'button', 'aria-pressed': String(on), title: on ? 'Togli il filtro' : 'Guarda solo chi ha risposto così', onclick: () => toggleFilter(d.id, v) },
        el('span', { class: 'ob-al' }, t), el('span', { class: 'ob-tr' }, el('i', { style: 'width:' + w.toFixed(1) + '%' })),
        el('span', { class: 'ob-c' }, c == null ? '<5' : pc(c, x.answered)),
        el('span', { class: 'ob-c ob-pay' }, !c || a[OUT.k] == null ? '' : OUT.s + ' ' + pc(a[OUT.k], c)));
    });
    if (x.skipped) rows.push(el('div', { class: 'ob-ar ob-sk' }, el('span', { class: 'ob-al' }, 'Saltata'),
      el('span', { class: 'ob-tr' }, el('i', { style: 'width:' + (x.seen ? Math.min(100, x.skipped / x.seen * 100) : 0).toFixed(1) + '%' })),
      el('span', { class: 'ob-c' }, pc(x.skipped, x.seen)), el('span')));
    const oth = (st.other || []).filter((e) => e.q === d.id).slice(0, 6);
    const inDraft = (e) => ((F() && F().varianti) || []).some((vv) => { const q = vv.domande.find((y) => y.id === e.q); return q && (q.scelte || []).some((o) => o.t.toLowerCase() === String(e.t).toLowerCase()); });
    return el('div', { class: 'ob-xp' }, ...rows,
      d.tipo === 'piu' ? hint('Più risposte a testa: la somma supera 100%.') : null,
      oth.length ? el('div', { class: 'ob-oth' }, hint('Scritto in «Altro»'), ...oth.map((e) => el('div', { class: 'ob-othr' }, el('span', null, e.t),
        el('span', { class: 'ob-c' }, e.n == null ? '<5' : num(e.n)),
        canEdit() && !inDraft(e) ? el('button', { class: 'ob-lnk', type: 'button', onclick: () => addFromOther(e) }, '＋ Risposta') : el('span')))) : null);
  }
  function toggleFilter(q, v) {
    const i = O.filters.findIndex((f) => f.q === q && f.v === v);
    if (i >= 0) O.filters.splice(i, 1);
    else { if (O.filters.length >= 8) { toast('Al massimo 8 filtri insieme'); return; } O.filters.push({ q, v }); }
    refreshStats();
  }
  function pickQ(id) { O.sel[selKey()] = id; paintLeft(); sendPv(undefined, true); }
  function pickVar(id) { O.vid[O.fase] = id; refreshStats(); still(LEFT, () => paintLeft(true)); sendPv(undefined, true); }
  function pickFase(k) {
    if (O.fase === k) return;
    O.fase = k; setPref('fase', k); O.filters = []; O.edit = null;
    fixFase(); PAINTED = ''; paint(); refreshStats();
  }
  function openEdit(id) {
    O.edit = id; O.sel[selKey()] = id; paintLeft(true); sendPv(undefined, true);
    const t = QE && QE.querySelector('.ob-edb input'); if (t) t.focus({ preventScroll: true });
    if (window.innerWidth <= 900) { if (LEFT) LEFT.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (BODY && LEFT) { const y = LEFT.getBoundingClientRect().top - BODY.getBoundingClientRect().top + BODY.scrollTop - 12; if (BODY.scrollTop > y) BODY.scrollTo({ top: y, behavior: 'smooth' }); }
  }
  function closeEdit() { O.edit = null; paintLeft(true); sendPv(undefined, true); }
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
    touch(); paintState(); paintLeft(true); schedulePv();
    toast(size > 5 ? '«' + e.t + '» aggiunta: ora ci sono ' + size + ' risposte, la tua regola è massimo 5' : '«' + e.t + '» aggiunta nella bozza');
  }
  async function csv() {
    try {
      const r = await sql('onboarding_rows', statArgs());
      const rows = (r && r.rows) || [];
      if (!rows.length) { toast('Nessuna risposta da scaricare'); return; }
      const cols = ['giro', 'versione', 'variante', 'dispositivo', 'lingua', 'giorni_fa', 'domanda', 'posizione', 'risposta', 'altro', 'ms', 'saltata', 'indietro', 'da_link', 'finito', 'genera_7g', 'paga_30g'];
      // niente formule: una cella che parte con = + - @ diventa testo
      const cellOf = (x) => { let s = x == null ? '' : typeof x === 'boolean' ? (x ? '1' : '0') : String(x); if (/^[=+\-@\t\r]/.test(s)) s = '\'' + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const text = [cols.join(',')].concat(rows.map((o) => cols.map((c) => cellOf(o[c])).join(','))).join('\r\n');
      const day = new Date().toISOString().slice(0, 10);
      if (download('onboarding-' + O.fase + '-' + day + '.csv', text)) toast('CSV con ' + num(rows.length) + (rows.length === 1 ? ' riga' : ' righe'));
      else toast('Il download non è riuscito');
    } catch (e) { toast(explain(e)); }
  }

  // ------------------------------------------------------------------ modifica di una domanda o della fine
  function editor() {
    const v = V(), box = el('section', { class: 'ob-ed', 'aria-label': 'Modifica' });
    const fs = el('fieldset', { class: 'ob-edb', disabled: !canEdit() });
    if (O.edit === '__fine') fineEditor(box, fs, v); else qEditor(box, fs, v, dq(O.edit));
    return box;
  }
  // dopo una modifica: stato, anteprima e salvataggio; l'editor si ridisegna solo se serve (mai mentre scrivi in un campo)
  function afterEdit(full) {
    if (full) { const y = BODY ? BODY.scrollTop : 0; paintLeft(true); if (BODY) BODY.scrollTop = y; } else refreshTr();
    paintState(); schedulePv(); touch();
  }
  // «Altre lingue» segue i testi italiani mentre scrivi (se non stai scrivendo proprio lì)
  function refreshTr() {
    const box = QE && QE.querySelector('.ob-trd'); if (!box || box.contains(document.activeElement)) return;
    const v = V(); if (!v) return;
    const list = O.edit === '__fine' ? (v.fine ? trFine(v.fine) : null) : dq(O.edit) ? trFields(dq(O.edit)) : null; if (!list) return;
    box.replaceWith(trEditor(list));
  }
  function edHead(title, extra) {
    return el('div', { class: 'ob-edh' },
      el('button', { class: 'ob-back', type: 'button', onclick: closeEdit }, ico(BACK, 16), 'Domande'),
      el('span', { class: 'ob-sv' }, title), el('span', { class: 'ob-sp' }), ...(extra || []));
  }
  const edFoot = () => el('div', { class: 'ob-edf' }, el('button', { class: 'btn sm primary', type: 'button', onclick: closeEdit }, 'Fatto'));
  function condEditor(c, before, onQ, onV, emptyText) {
    const qs = before.filter((x) => x.scelte && x.scelte.length);
    const q = c && before.find((x) => x.id === c.q);
    const s = el('select', { class: 'search ob-in', 'aria-label': 'In base a quale domanda', onchange: (e) => onQ(e.target.value) },
      el('option', { value: '' }, emptyText), ...qs.map((x) => el('option', { value: x.id, selected: !!(c && c.q === x.id) }, 'Solo chi ha risposto a «' + noQ(x.titolo) + '»')));
    return el('div', { class: 'ob-cond' }, s,
      q ? el('div', { class: 'ob-chks' }, ...q.scelte.map((o) => el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String((c.in || []).includes(o.v)), onclick: () => onV(o.v) }, o.t))) : null,
      c && !q ? hint('Questa domanda non c’è più prima: scegline un’altra.') : null);
  }
  const toggleIn = (c, val) => { c.in = (c.in || []).includes(val) ? c.in.filter((x) => x !== val) : (c.in || []).concat(val); };
  function qEditor(box, fs, v, d) {
    if (!d) return;
    const ed = canEdit(), i = v.domande.indexOf(d), before = v.domande.slice(0, i), multi = d.tipo === 'piu', n = d.scelte.length, vis = d.vis || {};
    box.append(edHead('Domanda ' + (i + 1) + ' di ' + v.domande.length, ed ? [
      el('button', { class: 'ob-ib', type: 'button', 'aria-label': 'Sposta su', title: 'Sposta su', disabled: i === 0, onclick: () => qMove(d, -1) }, ico(UP, 16)),
      el('button', { class: 'ob-ib', type: 'button', 'aria-label': 'Sposta giù', title: 'Sposta giù', disabled: i === v.domande.length - 1, onclick: () => qMove(d, 1) }, ico(DOWN, 16)),
      el('button', { class: 'ob-del', type: 'button', onclick: () => qDel(d) }, 'Togli')] : []));
    if (!ed) fs.append(hint('Solo lettura: per cambiare serve il permesso di decidere sulle segnalazioni.'));
    if (n > 5) fs.append(el('div', { class: 'ob-warn' }, 'Ci sono ' + n + ' risposte: la tua regola è massimo 5.'));
    if (d.mostra && !(d.mostra.in || []).length) fs.append(el('div', { class: 'ob-warn' }, 'In «Chi la vede» scegli almeno una risposta, altrimenti non la vede nessuno.'));
    if (d.attiva === false) fs.append(el('div', { class: 'ob-warn' }, 'Spenta: non la vede nessuno. La riaccendi da «Altre opzioni».'));
    fs.append(field('Domanda', inp(d.titolo, 120, (e) => { d.titolo = e.target.value; afterEdit(); }, { title: '{nome} diventa il nome della persona' })));
    fs.append(field('Riga sotto', inp(d.sotto || '', 120, (e) => { const t = e.target.value; if (t.trim()) d.sotto = t; else delete d.sotto; afterEdit(); }, { placeholder: 'Facoltativa' })));
    if (i === 0) fs.append(field('Saluto sopra', inp(d.saluto === true ? 'Ciao {nome}' : d.saluto || '', 60, (e) => { const t = e.target.value; if (!t.trim()) delete d.saluto; else d.saluto = t.trim() === 'Ciao {nome}' ? true : t; afterEdit(); }, { placeholder: 'Nessuno' })));
    // risposte
    const ans = d.scelte.map((o, j) => el('div', { class: 'ob-an' },
      el('span', { class: 'ob-mv' },
        el('button', { type: 'button', 'aria-label': 'Sposta su', disabled: j === 0, onclick: () => { d.scelte.splice(j, 1); d.scelte.splice(j - 1, 0, o); afterEdit(true); } }, ico(UP, 12)),
        el('button', { type: 'button', 'aria-label': 'Sposta giù', disabled: j === n - 1, onclick: () => { d.scelte.splice(j, 1); d.scelte.splice(j + 1, 0, o); afterEdit(true); } }, ico(DOWN, 12))),
      inp(o.t, 60, (e) => {
        o.t = e.target.value;
        if (NEW.has(o)) { let c = slug(o.t); while (d.scelte.some((x) => x !== o && x.v === c)) c = (c + '_').slice(-32); o.v = c; }
        afterEdit();
      }, { 'aria-label': 'Risposta ' + (j + 1) }),
      el('button', { class: 'ob-x', type: 'button', 'aria-label': 'Togli la risposta', onclick: () => oDel(d, j) }, '×')));
    fs.append(el('div', { class: 'ob-fld' },
      el('div', { class: 'ob-flh' }, el('span', null, 'Risposte'), seg([['una', 'Una sola'], ['piu', 'Più di una']], multi ? 'piu' : 'una', (t) => { d.tipo = t; if (t === 'una') d.scelte.forEach((o) => delete o.sola); afterEdit(true); }, 'Quante risposte', 'ob-mini')),
      el('div', { class: 'ob-ans' }, ...ans),
      ed ? el('button', { class: 'ob-add', type: 'button', disabled: n >= 12, onclick: () => addOpt(d) }, ico(PLUS), 'Aggiungi risposta') : null));
    // chi la vede
    fs.append(el('div', { class: 'ob-fld' }, el('span', null, 'Chi la vede'),
      condEditor(d.mostra, before, (q) => { if (q) d.mostra = { q, in: [] }; else delete d.mostra; afterEdit(true); }, (x) => { toggleIn(d.mostra, x); afterEdit(true); }, 'Tutti')));
    // altre opzioni
    const special = d.scelte.map((o) => el('div', { class: 'ob-sp2' },
      el('span', { class: 'ob-spn' }, o.t, el('code', { class: 'ob-code', title: 'Il codice che finisce nei dati' }, o.v)),
      el('div', { class: 'ob-chks' },
        el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String(!!o.fissa), title: 'Resta in fondo anche con l’ordine a caso', onclick: () => { if (o.fissa) delete o.fissa; else o.fissa = true; afterEdit(true); } }, 'In fondo'),
        multi ? el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String(!!o.sola), title: 'Se la scelgono, toglie le altre', onclick: () => { if (o.sola) delete o.sola; else o.sola = true; afterEdit(true); } }, 'Da sola') : null,
        el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String(o.altro != null), title: 'Apre un campo per scrivere', onclick: () => { if (o.altro != null) delete o.altro; else o.altro = 'Scrivi qui'; afterEdit(true); } }, 'Campo per scrivere')),
      o.altro != null ? inp(o.altro, 40, (e) => { o.altro = e.target.value; afterEdit(); }, { 'aria-label': 'Testo nel campo di «' + o.t + '»' }) : null,
      o.mostra ? el('span', { class: 'ob-hint' }, 'Solo se ' + condText(o.mostra, v), ' ', el('button', { class: 'ob-lnk', type: 'button', onclick: () => { delete o.mostra; afterEdit(true); } }, 'togli la regola')) : null));
    const tdiv = d.titoloSe
      ? el('div', { class: 'ob-fld' }, el('span', null, 'Titolo diverso'),
        condEditor(d.titoloSe.se, before, (q) => { if (q) d.titoloSe.se = { q, in: [] }; else delete d.titoloSe; afterEdit(true); }, (x) => { toggleIn(d.titoloSe.se, x); afterEdit(true); }, 'Nessuno'),
        inp(d.titoloSe.t, 120, (e) => { d.titoloSe.t = e.target.value; afterEdit(); }, { 'aria-label': 'Titolo diverso' }))
      : el('button', { class: 'ob-add', type: 'button', disabled: !before.some((x) => x.scelte && x.scelte.length), onclick: () => {
        const prev = before.slice().reverse().find((x) => x.scelte && x.scelte.length); d.titoloSe = { se: { q: prev.id, in: [] }, t: d.titolo }; afterEdit(true);
      } }, ico(PLUS), 'Titolo diverso per chi ha risposto in un certo modo');
    const tile = (lbl, img, on, set) => el('button', { class: 'ob-mi' + (img ? '' : ' txt'), type: 'button', 'aria-pressed': String(on), title: lbl, onclick: set },
      img ? el('img', { src: MEDIA_BASE + img + '.jpg', alt: '', loading: 'lazy' }) : null, el('span', null, lbl));
    const keepTxt = (o) => { const x = {}; if (vis.cap) x.cap = vis.cap; if (vis.p) x.p = vis.p; if (vis.tr) x.tr = vis.tr; return Object.assign(o, x); };
    const tiles = MEDIA.map(([m, lbl]) => tile(lbl, m, vis.m === m, () => { d.vis = keepTxt({ m }); afterEdit(true); }));
    tiles.push(tile('Tre foto', 'm-ritratto', !!vis.foto, () => { d.vis = keepTxt({ foto: true }); afterEdit(true); }));
    tiles.push(tile('Onda della voce', null, !!vis.onda, () => { d.vis = keepTxt({ onda: true }); afterEdit(true); }));
    if (d.scelte.some((o) => o.vis)) tiles.push(tile('Le immagini delle risposte', null, !!vis.mosaico, () => { d.vis = { mosaico: true }; afterEdit(true); }));
    fs.append(det('more', 'Altre opzioni', null, [
      el('div', { class: 'ob-tgls' },
        tgl(d.mescola, 'Risposte in ordine casuale', null, () => { if (d.mescola) delete d.mescola; else d.mescola = true; afterEdit(true); }),
        tgl(d.colonne === 2, 'Risposte su due colonne', null, () => { if (d.colonne === 2) delete d.colonne; else d.colonne = 2; afterEdit(true); }),
        tgl(d.link, 'Già scelta dal link del creator', 'noonframe.com/studio/?ref= e il codice della risposta', () => { if (d.link) delete d.link; else d.link = true; afterEdit(true); }),
        tgl(d.attiva !== false, 'Accesa', null, () => { if (d.attiva === false) delete d.attiva; else d.attiva = false; afterEdit(true); })),
      el('div', { class: 'ob-fld' }, el('span', null, 'Risposte speciali'), el('div', { class: 'ob-sps' }, ...special)),
      tdiv,
      el('div', { class: 'ob-fld' }, el('span', null, 'A destra'), el('div', { class: 'ob-media' }, ...tiles),
        vis.mosaico ? null : el('div', { class: 'ob-row2' },
          inp(vis.cap || '', 60, (e) => { d.vis = d.vis || {}; if (e.target.value.trim()) d.vis.cap = e.target.value; else delete d.vis.cap; afterEdit(); }, { placeholder: 'Modello e durata', 'aria-label': 'Modello e durata' }),
          inp(vis.p || '', 200, (e) => { d.vis = d.vis || {}; if (e.target.value.trim()) d.vis.p = e.target.value; else delete d.vis.p; afterEdit(); }, { placeholder: 'Prompt', 'aria-label': 'Prompt' }))),
    ]));
    fs.append(trEditor(trFields(d)));
    box.append(fs, edFoot());
  }
  // altre lingue: una riga per testo, con lo stato (da fare, da rifare perché l'italiano è cambiato, fatta)
  function trEditor(list) {
    const c = { manca: 0, vecchia: 0 };
    list.forEach(([node, f, , it]) => { const s = trState(node, f, it, O.trlang); if (s !== 'ok') c[s]++; });
    const sumTxt = label(LANGS, O.trlang) + ': ' + (c.manca || c.vecchia ? [c.manca ? c.manca + ' da fare' : '', c.vecchia ? c.vecchia + ' da rifare' : ''].filter(Boolean).join(', ') : 'fatte');
    const rows = list.map(([node, f, lbl, it]) => {
      const s = trState(node, f, it, O.trlang), cur = node.tr && node.tr[O.trlang] && node.tr[O.trlang][f];
      const itEl = el('span', null, it);
      const stEl = el('span', { class: 'ob-trs ' + s }, s === 'ok' ? 'Fatta' : s === 'vecchia' ? 'Da rifare' : 'Da fare');
      return el('div', { class: 'ob-trr' },
        el('div', { class: 'ob-tri' }, el('small', null, lbl), itEl),
        inp(cur ? cur[0] : '', 200, (e) => {
          const now = itOf(node, f); itEl.textContent = now;
          trSet(node, f, now, O.trlang, e.target.value);
          const ns = trState(node, f, now, O.trlang); stEl.className = 'ob-trs ' + ns; stEl.textContent = ns === 'ok' ? 'Fatta' : ns === 'vecchia' ? 'Da rifare' : 'Da fare';
          afterEdit();
        }, { 'aria-label': lbl + ' in ' + label(LANGS, O.trlang).toLowerCase(), placeholder: s === 'vecchia' && cur ? 'Era: ' + cur[1] : '' }),
        stEl);
    });
    const box = det('tr', 'Altre lingue', sumTxt, [seg(LANGS, O.trlang, (l) => { O.trlang = l; box.replaceWith(trEditor(list)); }, 'Lingua', 'ob-mini'), trBtn(() => list.map(([n, f, b]) => [n, f, b, itOf(n, f)]), () => { if (box.isConnected) box.replaceWith(trEditor(list.map(([n, f, b]) => [n, f, b, itOf(n, f)]))); }), ...rows], 'ob-trd');
    return box;
  }
  function fineEditor(box, fs, v) {
    const fi = v.fine || (v.fine = { titolo: '', base: '', righe: [] });
    fi.righe = fi.righe || [];
    const qs = v.domande.filter((x) => x.scelte && x.scelte.length);
    const ms = v.domande.filter((x) => (x.scelte || []).some((o) => o.vis));
    box.append(edHead('Fine'));
    if (!canEdit()) fs.append(hint('Solo lettura: per cambiare serve il permesso di decidere sulle segnalazioni.'));
    fs.append(field('Titolo', inp(fi.titolo, 80, (e) => { fi.titolo = e.target.value; afterEdit(); }, { title: '{nome} diventa il nome della persona' })));
    fs.append(field('Frase sotto', inp(fi.base || '', 160, (e) => { fi.base = e.target.value; afterEdit(); })));
    const rules = fi.righe.map((r, j) => {
      const q = v.domande.find((x) => x.id === (r.se || {}).q);
      return el('div', { class: 'ob-rule' },
        el('div', { class: 'ob-ruleh' },
          el('select', { class: 'search ob-in', 'aria-label': 'In base a quale domanda', onchange: (e) => { r.se = { q: e.target.value, in: [] }; afterEdit(true); } },
            ...qs.map((x) => el('option', { value: x.id, selected: x.id === (r.se || {}).q }, 'Se a «' + noQ(x.titolo) + '» risponde'))),
          el('button', { class: 'ob-x', type: 'button', 'aria-label': 'Togli la frase', onclick: () => { fi.righe.splice(j, 1); afterEdit(true); } }, '×')),
        el('div', { class: 'ob-chks' }, ...(q ? q.scelte.map((o) => el('button', { class: 'ob-tg', type: 'button', 'aria-pressed': String((r.se.in || []).includes(o.v)), onclick: () => { toggleIn(r.se, o.v); afterEdit(true); } }, o.t)) : [])),
        inp(r.t || '', 160, (e) => { r.t = e.target.value; afterEdit(); }, { 'aria-label': 'Frase', placeholder: 'Al posto della frase sotto' }));
    });
    if (O.det.righe == null && fi.righe.length) O.det.righe = true;
    fs.append(det('righe', 'Frase diversa secondo la risposta', fi.righe.length ? String(fi.righe.length) : null, [
      el('div', { class: 'ob-rules' }, ...rules),
      canEdit() ? el('button', { class: 'ob-add', type: 'button', disabled: !qs.length, onclick: () => {
        const q = qs.find((x) => x.tipo !== 'piu') || qs[0]; fi.righe.push({ se: { q: q.id, in: [] }, t: '' }); O.det.righe = true; afterEdit(true);
        const all = QE.querySelectorAll('.ob-rule input'); const last = all[all.length - 1]; if (last) last.focus();
      } }, ico(PLUS), 'Aggiungi una frase') : null,
      hint('Vale la prima che corrisponde, dall’alto.')]));
    fs.append(field('A destra', el('select', { class: 'search ob-in', onchange: (e) => { if (e.target.value) fi.mosaico = e.target.value; else delete fi.mosaico; afterEdit(); } },
      el('option', { value: '' }, 'Il video dell’ultima domanda'), ...ms.map((x) => el('option', { value: x.id, selected: fi.mosaico === x.id }, 'Quello che ha scelto in «' + noQ(x.titolo) + '»')))));
    fs.append(trEditor(trFine(fi)));
    box.append(fs, edFoot());
  }
  function addQ() {
    const v = V(); if (!v || v.domande.length >= 12) return;
    let n = v.domande.length + 1, id = 'domanda_' + n; while (v.domande.some((d) => d.id === id)) id = 'domanda_' + (++n);
    const sel = curSel(), i = v.domande.findIndex((d) => d.id === sel);
    const s1 = { v: 'prima', t: 'Prima risposta' }, s2 = { v: 'seconda', t: 'Seconda risposta' }; NEW.add(s1); NEW.add(s2);
    v.domande.splice(i < 0 ? v.domande.length : i + 1, 0, { id, tipo: 'una', titolo: 'Nuova domanda', scelte: [s1, s2], vis: { m: 'hw-eroe' } });
    touch(); paintState(); openEdit(id);
    const t = QE && QE.querySelector('.ob-edb input'); if (t) t.select();
  }
  function qMove(d, by) { const v = V(), i = v.domande.indexOf(d), j = i + by; if (j < 0 || j >= v.domande.length) return; v.domande.splice(i, 1); v.domande.splice(j, 0, d); afterEdit(true); }
  async function qDel(d) {
    const v = V();
    if (v.domande.length <= 1) { toast('Serve almeno una domanda'); return; }
    const refs = v.domande.filter((x) => x !== d && ((x.mostra && x.mostra.q === d.id) || (x.titoloSe && x.titoloSe.se && x.titoloSe.se.q === d.id) || (x.scelte || []).some((o) => o.mostra && o.mostra.q === d.id)));
    const txt = refs.length ? 'Perdono la regola che dipende da questa: ' + refs.map((x) => '«' + x.titolo + '»').join(', ') + '.' : 'Le risposte già raccolte restano nei dati.';
    if (!(await askOk(txt, { title: 'Togliere «' + d.titolo + '»?', ok: 'Togli', danger: true }))) return;
    v.domande.forEach((x) => { if (x.mostra && x.mostra.q === d.id) delete x.mostra; if (x.titoloSe && x.titoloSe.se && x.titoloSe.se.q === d.id) delete x.titoloSe; (x.scelte || []).forEach((o) => { if (o.mostra && o.mostra.q === d.id) delete o.mostra; }); });
    if (v.fine) { v.fine.righe = (v.fine.righe || []).filter((r) => !r.se || r.se.q !== d.id); if (v.fine.mosaico === d.id) delete v.fine.mosaico; }
    const i = v.domande.indexOf(d); v.domande.splice(i, 1);
    O.sel[selKey()] = (v.domande[i] || v.domande[i - 1] || { id: '__fine' }).id;
    O.edit = null; touch(); paintState(); paintLeft(true); sendPv(undefined, true);
  }
  function oDel(d, j) {
    if (d.scelte.length <= 2) { toast('Servono almeno 2 risposte'); return; }
    const [o] = d.scelte.splice(j, 1);
    const v = V();
    v.domande.forEach((x) => [x.mostra, x.titoloSe && x.titoloSe.se].concat((x.scelte || []).map((s) => s.mostra)).forEach((c) => { if (c && c.q === d.id) c.in = (c.in || []).filter((y) => y !== o.v); }));
    if (v.fine) (v.fine.righe || []).forEach((r) => { if (r.se && r.se.q === d.id) r.se.in = (r.se.in || []).filter((y) => y !== o.v); });
    afterEdit(true);
  }
  function addOpt(d) {
    let n = d.scelte.length + 1, code = 'scelta_' + n; while (d.scelte.some((o) => o.v === code)) code = 'scelta_' + (++n);
    const at = d.scelte.findIndex((o) => o.fissa), o = { v: code, t: 'Nuova risposta' }; NEW.add(o);
    d.scelte.splice(at < 0 ? d.scelte.length : at, 0, o);
    afterEdit(true);
    const ins = QE.querySelectorAll('.ob-an input'); const x = ins[at < 0 ? d.scelte.length - 1 : at]; if (x) { x.focus(); x.select(); }
  }

  // ------------------------------------------------------------------ anteprima: l'onboarding vero di Studio, in una cornice della stessa origine
  function frame() {
    const f = el('iframe', { src: PV_SRC, title: 'Anteprima dell’onboarding', sandbox: 'allow-scripts allow-same-origin', referrerpolicy: 'no-referrer' });
    frames.set(f, false);
    f.addEventListener('load', () => { setTimeout(() => { frames.set(f, true); sendTo(f, undefined, true); }, 120); });
    return f;
  }
  function buildPv() {
    if (!PV) return;
    for (const f of [...frames.keys()]) if (!f.isConnected) frames.delete(f);
    const lang = el('select', { class: 'search ob-in ob-pvl', 'aria-label': 'Lingua dell’anteprima', onchange: (e) => { O.pvlang = e.target.value; sendPv(); } },
      ...PV_LANGS.map(([k, l]) => el('option', { value: k, selected: O.pvlang === k }, l)));
    PVF = frame();
    PVB = el('div', { class: 'ob-ph' }, PVF);
    rc(PV, el('div', { class: 'ob-pvh' }, lang, el('span', { class: 'ob-sp' }),
      el('button', { class: 'btn sm ghost', type: 'button', title: 'A tutto schermo, come sul computer', onclick: openFull }, ico(FULLI, 15), 'Computer')), PVB);
    if (typeof ResizeObserver === 'function') { pvRO = new ResizeObserver(() => sizePv()); pvRO.observe(PV); if (BODY) pvRO.observe(BODY); }
    requestAnimationFrame(sizePv);
  }
  // telefono a grandezza reale (390 px); più piccolo solo se la colonna è più stretta; alto quanto lo schermo
  function sizePv() {
    if (!PV || !PVF || !PV.isConnected) return;
    const s = Math.min(1, Math.max(200, PV.clientWidth) / 390);
    const phone = window.innerWidth <= 900;
    const avail = phone ? window.innerHeight * 0.8 : (BODY ? BODY.clientHeight : window.innerHeight) - 76;
    const H = Math.round(Math.max(600, Math.min(844, avail / s)));
    Object.assign(PVF.style, { width: '390px', height: H + 'px', transform: s < 1 ? 'scale(' + s + ')' : '' });
    Object.assign(PVB.style, { width: Math.round(390 * s) + 'px', height: Math.round(H * s) + 'px' });
  }
  function pvMsg(goto) {
    const f = F(), v = V(); if (!f || !v) return null;
    const sel = O.edit || curSel();
    const g = goto !== undefined ? goto : sel === '__fine' ? '__fine' : sel || null;
    const nome = String((ME && ME.name) || '').trim().split(/\s+/)[0] || 'Giulia';
    return { ob: 'config', data: { fase: { nome: f.nome, saltabile: f.saltabile !== false, quando: f.quando }, domande: clone(v.domande), fine: clone(v.fine || {}), nome, lang: O.pvlang, variant: v.id }, goto: g };
  }
  function sendTo(f, goto, force) {
    if (!f.isConnected || !f.contentWindow || !frames.get(f)) return;
    const m = pvMsg(goto); if (!m) return;
    const s = JSON.stringify(m);
    if (!force && lastSent.get(f) === s) return;
    lastSent.set(f, s);
    try { f.contentWindow.postMessage(m, location.origin); } catch (e) { /* cornice non pronta */ }
  }
  function sendPv(goto, force) { for (const [f, ok] of [...frames]) { if (!f.isConnected) frames.delete(f); else if (ok) sendTo(f, goto, force); } }
  const schedulePv = () => { clearTimeout(pvT); pvT = setTimeout(() => sendPv(), 180); };
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.ob !== 'pronto') return;
    for (const f of frames.keys()) if (e.source === f.contentWindow) { frames.set(f, true); sendTo(f, undefined, true); }
  });
  addEventListener('resize', () => { if (PV && PV.isConnected) sizePv(); });
  // «Computer»: lo stesso onboarding a tutto schermo, come lo vede chi entra dal computer
  function openFull() {
    closeFull();
    const f = frame();
    const x = el('button', { class: 'btn ob-fullx', type: 'button', onclick: closeFull }, 'Chiudi');
    FULL = el('div', { class: 'ob-full', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Anteprima a tutto schermo' }, f, x);
    document.body.append(FULL);
    document.addEventListener('keydown', fullEsc);
    x.focus();
  }
  function closeFull() {
    if (!FULL) return;
    FULL.querySelectorAll('iframe').forEach((f) => frames.delete(f));
    FULL.remove(); FULL = null;
    document.removeEventListener('keydown', fullEsc);
  }
  const fullEsc = (e) => { if (e.key === 'Escape') closeFull(); };

  // ------------------------------------------------------------------ menu «⋯»
  function openMenu(btn) {
    if (MENU) { closeMenu(); return; }
    const ed = canEdit(), ch = changes();
    const item = (t, fn, cls) => el('button', { class: 'ob-mit' + (cls ? ' ' + cls : ''), type: 'button', role: 'menuitem', onclick: () => { closeMenu(); fn(); } }, t);
    MENU = el('div', { class: 'ob-menu', role: 'menu', 'aria-label': 'Altro' },
      item('Test A/B', openAB),
      item('Impostazioni della fase', openSettings),
      item('Versioni', openVersions),
      ed ? item('Nuova fase', newPhase) : null,
      FO() && varOnline() ? item('Scarica CSV', csv) : null,
      ed && ch.length && O.d.online ? item('Scarta le modifiche', discard, 'bad') : null);
    document.body.append(MENU);
    const r = btn.getBoundingClientRect();
    MENU.style.top = Math.round(r.bottom + 6) + 'px';
    MENU.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    setTimeout(() => { document.addEventListener('pointerdown', outMenu, true); document.addEventListener('keydown', keyMenu, true); }, 0);
    MENU.querySelector('button').focus();
  }
  function closeMenu(back) {
    if (!MENU) return;
    MENU.remove(); MENU = null;
    document.removeEventListener('pointerdown', outMenu, true); document.removeEventListener('keydown', keyMenu, true);
    if (MENUB) { MENUB.setAttribute('aria-expanded', 'false'); if (back) MENUB.focus(); }
  }
  const outMenu = (e) => { if (MENU && !MENU.contains(e.target) && !(MENUB && MENUB.contains(e.target))) closeMenu(); };
  function keyMenu(e) {
    if (!MENU) return;
    const items = [...MENU.querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Tab') closeMenu();
  }

  // ------------------------------------------------------------------ test A/B
  function openAB() {
    const w = win('Test A/B', () => { paintState(); paintNums(); paintLeft(true); sendPv(undefined, true); });
    const args = { flow: O.fase, days: O.days };
    const draw = () => {
      const f = F(), vs = f.varianti || [], ed = canEdit(), fo = FO();
      const sum = vs.reduce((a, v) => a + (+v.quota || 0), 0);
      const sumEl = el('p', { class: 'ob-hint ob-bad', 'aria-live': 'polite' }, sum === 100 ? '' : 'Fanno ' + sum + '%: devono fare 100%.');
      const rows = vs.map((v) => el('div', { class: 'ob-abr' },
        el('b', null, v.id),
        el('label', { class: 'ob-q100' }, el('input', { class: 'search ob-in', type: 'number', min: '0', max: '100', step: '5', value: String(v.quota ?? 0), 'aria-label': 'Quante persone vedono la ' + v.id + ', in percentuale', disabled: !ed || vs.length === 1,
          oninput: (e) => { v.quota = Math.max(0, Math.min(100, Math.round(+e.target.value || 0))); touch(); const s = vs.reduce((a, y) => a + (+y.quota || 0), 0); sumEl.textContent = s === 100 ? '' : 'Fanno ' + s + '%: devono fare 100%.'; } }), '%'),
        inp(v.nota || '', 120, (e) => { const t = e.target.value; if (t.trim()) v.nota = t; else delete v.nota; touch(); }, { placeholder: 'Cosa cambia', 'aria-label': 'Cosa cambia nella ' + v.id, disabled: !ed }),
        ed && vs.length > 1 ? el('button', { class: 'ob-x', type: 'button', 'aria-label': 'Togli la ' + v.id, onclick: () => removeVariant(v, draw) }, '×') : el('span')));
      const next = IDS.find((x) => !vs.some((v) => v.id === x));
      const tools = ed ? el('div', { class: 'ob-tools' },
        vs.length > 1 ? el('button', { class: 'btn sm', type: 'button', onclick: () => { splitEqual(f); touch(); draw(); } }, 'Dividi in parti uguali') : null,
        vs.length < 4 ? el('button', { class: 'btn sm' + (vs.length === 1 ? ' primary' : ''), type: 'button', onclick: () => { newVariant(); w.close(); } }, ico(PLUS), 'Prova una ' + next) : null) : null;
      rc(w.box, w.top('Test A/B · ' + (f.nome || O.fase)),
        vs.length === 1 && ed ? hint('La ' + next + ' parte come copia della ' + V().id + ': la cambi come vuoi e la vede metà delle persone. La stessa persona resta sempre nella sua.') : null,
        el('div', { class: 'ob-abs' }, ...rows), sumEl, tools,
        fo && vs.length > 1 ? results(draw) : null,
        w.foot(el('button', { class: 'btn primary', type: 'button', onclick: w.close }, 'Fatto')));
    };
    // risultati delle varianti online, senza filtri
    const results = (redraw) => {
      const sec = el('div', { class: 'ob-abres' }, el('h3', null, 'Come va', el('span', { class: 'ob-sum' }, 'ultimi ' + O.days + ' giorni')));
      const c = statOf(args);
      if (!c.v) { sec.append(c.err && !c.p ? el('div', { class: 'err' }, c.err) : hint('Caricamento…')); return sec; }
      const list = (c.v.variants || []).slice().sort((a, b) => a.id.localeCompare(b.id));
      if (!list.length) { sec.append(hint('Ancora nessuno nel periodo.')); return sec; }
      const OUT = outOf(FO()), A = list.find((x) => x.id === 'A') || list[0], vs = F().varianti || [];
      const rate = (x, n) => (x == null || n == null || !n ? null : x / n);
      const cell = (x, n) => (n == null ? '–' : x == null ? '<5' : pc(x, n));
      const prob = (b) => {
        if (b === A) return '–';
        const pa = rate(A.done, A.n), pb = rate(b.done, b.n);
        if (pa == null || pb == null || A.n < MIN || b.n < MIN) return 'presto';
        const se = Math.sqrt(pa * (1 - pa) / A.n + pb * (1 - pb) / b.n) || 1e-9;
        const p = 0.5 * (1 + erf((pb - pa) / se / Math.SQRT2));
        return p > 0.95 ? 'sì (' + pc(p, 1) + ')' : p < 0.05 ? 'no (' + pc(p, 1) + ')' : 'presto (' + pc(p, 1) + ')';
      };
      sec.append(el('div', { class: 'ob-tw' }, el('table', { class: 'tbl ob-tbl' },
        el('thead', null, el('tr', null, el('th'), el('th', { class: 'num' }, 'Persone'), el('th', { class: 'num' }, 'Finiscono'), el('th', { class: 'num' }, OUT.h), el('th', { class: 'num' }, 'Meglio della ' + A.id + '?'), el('th'))),
        el('tbody', null, ...list.map((x) => {
          const inDraft = vs.find((v) => v.id === x.id);
          return el('tr', { class: 'ob-nohover' }, el('td', null, el('b', null, x.id)),
            el('td', { class: 'num' }, x.n == null ? '<5' : num(x.n)), el('td', { class: 'num' }, cell(x.done, x.n)), el('td', { class: 'num' }, cell(x[OUT.k], x.n)),
            el('td', { class: 'num' }, prob(x)),
            el('td', null, canEdit() && inDraft && vs.length > 1 ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => keepOnly(inDraft, redraw) }, 'Tieni solo questa') : null));
        })))));
      sec.append(hint('«Meglio» = fa finire più persone; sopra il 95% è sì.'));
      return sec;
    };
    draw();
    // a ogni apertura i numeri nuovi; si ridisegna solo «Come va», così una quota che stai scrivendo resta lì
    if (w.box.querySelector('.ob-abres')) ask(args).then(() => { const old = w.box.isConnected && w.box.querySelector('.ob-abres'); if (old) old.replaceWith(results(draw)); });
  }
  function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }
  // una variante nuova: copia di quella aperta, quote divise in parti uguali
  function newVariant() {
    const f = F(), base = V(); if (!f || !base) return;
    const vs = f.varianti; if (vs.length >= 4) { toast('Al massimo 4 percorsi'); return; }
    const id = IDS.find((x) => !vs.some((v) => v.id === x));
    const nv = clone(base); nv.id = id; nv.nota = '';
    vs.push(nv); splitEqual(f);
    O.vid[O.fase] = id;
    const sel = O.sel[O.fase + '|' + base.id]; if (sel) O.sel[O.fase + '|' + id] = sel;
    touch();
    toast('La ' + id + ' è una copia della ' + base.id + ': cambiala come vuoi');
  }
  function splitEqual(f) { const n = f.varianti.length, q = Math.floor(100 / n); f.varianti.forEach((v, i) => { v.quota = q + (i === 0 ? 100 - q * n : 0); }); }
  async function removeVariant(v, redraw) {
    const f = F();
    if (!(await askOk('Le altre si dividono le sue persone. I dati già raccolti restano.', { title: 'Togliere la ' + v.id + '?', ok: 'Togli', danger: true }))) return;
    f.varianti = f.varianti.filter((x) => x !== v); splitEqual(f); fixFase();
    touch(); if (redraw) redraw();
  }
  async function keepOnly(v, redraw) {
    const f = F();
    if (!(await askOk('Resta solo la ' + v.id + ', vista da tutti. Va online con «Metti online».', { title: 'Tenere solo la ' + v.id + '?', ok: 'Tieni solo la ' + v.id }))) return;
    v.quota = 100; f.varianti = [v]; O.vid[O.fase] = v.id;
    touch(); if (redraw) redraw();
  }

  // ------------------------------------------------------------------ impostazioni della fase
  function openSettings() {
    const w = win('Impostazioni della fase', () => { paintState(); paintTop(); paintNums(); paintLeft(true); sendPv(undefined, true); });
    const f = F(), ed = canEdit();
    const set = (k, val) => { f[k] = val; touch(); };
    const sel = (list, cur, k) => el('select', { class: 'search ob-in', disabled: !ed, onchange: (e) => set(k, e.target.value) }, ...list.map(([x, l]) => el('option', { value: x, selected: cur === x }, l)));
    const swap = (k) => (e) => { f[k] = f[k] === false; touch(); e.currentTarget.setAttribute('aria-checked', String(f[k] !== false)); };
    const trs = el('div', { class: 'ob-fld' });
    const drawTrs = () => {
      const c = trCount(f);
      rc(trs, el('span', null, 'Traduzioni'),
        el('div', { class: 'ob-lgs' }, ...LANGS.map(([l, n]) => { const todo = c[l].manca + c[l].vecchia; return el('span', { class: 'ob-lg' + (todo ? ' todo' : '') }, n, el('small', null, todo ? todo + ' da fare' : 'fatte')); }), trBtn(() => trPhase(f), drawTrs)));
    };
    drawTrs();
    w.box.append(w.top('Impostazioni · ' + (f.nome || O.fase)),
      el('fieldset', { class: 'ob-set', disabled: !ed },
        field('Nome', inp(f.nome, 40, (e) => { f.nome = e.target.value; touch(); })),
        el('div', { class: 'ob-row2' }, field('Quando parte', sel(QUANDO, f.quando, 'quando')), field('Chi la vede', sel(PUBBLICO, f.pubblico || 'tutti', 'pubblico'))),
        el('div', { class: 'ob-tgls' },
          tgl(f.attiva !== false, 'Accesa', null, swap('attiva')),
          tgl(f.saltabile !== false, 'Si può saltare ogni domanda', null, swap('saltabile')),
          tgl(f.prima === 'prossimo', 'Chi c’era già prima la vede al prossimo accesso', null, (e) => { f.prima = f.prima === 'prossimo' ? 'no' : 'prossimo'; touch(); e.currentTarget.setAttribute('aria-checked', String(f.prima === 'prossimo')); }),
          tgl(f.ripeti === 'nuova', 'Quando cambi le domande, chi non l’ha finita la rivede', null, (e) => { f.ripeti = f.ripeti === 'nuova' ? 'mai' : 'nuova'; touch(); e.currentTarget.setAttribute('aria-checked', String(f.ripeti === 'nuova')); })),
        trs),
      w.foot(ed && keys().length > 1 ? el('button', { class: 'btn bad', type: 'button', onclick: () => { w.close(); removePhase(); } }, 'Togli la fase') : null,
        el('span', { class: 'ob-sp' }), el('button', { class: 'btn primary', type: 'button', onclick: w.close }, 'Fatto')));
  }
  async function removePhase() {
    const f = F();
    if (!(await askOk('La togli dalla bozza. Va via davvero quando metti online; le risposte raccolte restano.', { title: 'Togliere «' + f.nome + '»?', ok: 'Togli', danger: true }))) return;
    delete fasi()[O.fase]; O.fase = keys()[0] || ''; setPref('fase', O.fase); fixFase(); O.edit = null; O.filters = [];
    touch(); PAINTED = ''; paint();
  }
  function newPhase() {
    const w = win('Nuova fase');
    const nome = inp('Dopo la prima generazione', 40, null, { 'aria-label': 'Nome' });
    const q = el('select', { class: 'search ob-in', 'aria-label': 'Quando parte' }, ...QUANDO.map(([k, l]) => el('option', { value: k, selected: k === 'prima_generazione' }, l)));
    const p = el('select', { class: 'search ob-in', 'aria-label': 'Chi la vede' }, ...PUBBLICO.map(([k, l]) => el('option', { value: k, selected: k === 'tutti' }, l)));
    w.box.append(w.top('Nuova fase'), el('div', { class: 'ob-set' }, field('Nome', nome), el('div', { class: 'ob-row2' }, field('Quando parte', q), field('Chi la vede', p)),
      hint('Parte spenta, con una domanda d’esempio.')),
      w.foot(el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), el('button', { class: 'btn primary', type: 'button', onclick: create }, 'Crea')));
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
      O.fase = k; setPref('fase', k); O.vid[k] = 'A'; O.sel[k + '|A'] = 'domanda_1'; O.edit = null; O.filters = [];
      w.close(); touch(); PAINTED = ''; paint(); toast('Fase creata nella bozza, spenta');
    }
  }
  function openVersions() {
    const w = win('Versioni');
    const vers = (O.d && O.d.versions) || [], ed = canEdit();
    w.box.append(w.top('Versioni messe online'),
      vers.length ? el('div', { class: 'ob-vers' }, ...vers.map((x) => el('div', { class: 'ob-ver' },
        el('b', null, 'v' + x.version),
        el('div', null, el('span', null, x.note || ((x.changes || [])[0]) || 'Senza nota'), el('small', null, full(x.at) + (x.by ? ' · ' + String(x.by).split('@')[0] : ''))),
        x.version === O.d.version ? el('span', { class: 'ob-sv' }, 'Online') : ed ? el('button', { class: 'btn sm', type: 'button', onclick: () => { w.close(); restore(x.version); } }, 'Riporta nella bozza') : el('span')))) : hint('Nessuna versione online finora.'),
      w.foot(el('button', { class: 'btn primary', type: 'button', onclick: w.close }, 'Fatto')));
  }

  // ------------------------------------------------------------------ bozza: scarta, riporta, metti online, problemi
  async function discard() {
    if (!(await askOk('Torni alle domande online. Le modifiche della bozza si perdono.', { title: 'Scartare le modifiche?', ok: 'Scarta', danger: true }))) return;
    clearTimeout(O.saveT); if (O.savingP) await O.savingP;
    try {
      const r = await withBase(() => sql('onboarding_save', { op: 'discard', base: O.base }));
      O.draft = clone(r.draft); O.base = r.base; O.problems = r.problems || []; O.dirty = false; O.conflict = false; O.saveErr = '';
      if (O.d) { O.d.draft = r.draft; O.d.base = r.base; }
      fixFase(); O.edit = null; PAINTED = ''; paint(); toast('Modifiche scartate');
    } catch (e) { toast(explain(e)); }
  }
  async function restore(version) {
    if (!(await askOk('La bozza diventa uguale alla v' + version + '. Poi la rimetti online con «Metti online».', { title: 'Riportare la v' + version + ' nella bozza?', ok: 'Riporta' }))) return;
    clearTimeout(O.saveT); if (O.savingP) await O.savingP;
    try {
      const r = await withBase(() => sql('onboarding_save', { op: 'restore', version, base: O.base }));
      O.draft = clone(r.draft); O.base = r.base; O.problems = r.problems || []; O.dirty = false; O.conflict = false; O.saveErr = '';
      if (O.d) { O.d.draft = r.draft; O.d.base = r.base; }
      fixFase(); O.edit = null; PAINTED = ''; paint(); toast('v' + version + ' nella bozza');
    } catch (e) { toast(explain(e)); }
  }
  function openProblems() {
    const w = win('Da sistemare');
    w.box.append(w.top('Prima di mettere online'),
      el('ul', { class: 'ob-ul' }, ...O.problems.slice(0, 40).map((p) => el('li', null, p))),
      w.foot(el('button', { class: 'btn primary', type: 'button', onclick: w.close }, 'Ho capito')));
  }
  async function publish() {
    if (!(await saveNow())) { toast(O.conflict ? 'Prima scegli cosa fare con la bozza cambiata da un’altra scheda' : 'La bozza non si è salvata: riprova'); return; }
    if (O.problems.length) { openProblems(); return; }
    const ch = changes();
    if (!ch.length) { toast('Niente da mettere online'); return; }
    const todo = trTodo(trAll()).length;
    const w = win('Metti online');
    const noteIn = el('textarea', { class: 'note', maxlength: '300', rows: '2', placeholder: 'Cosa cambia (facoltativo)', 'aria-label': 'Nota della versione' });
    const ok = el('button', { class: 'btn primary', type: 'button', onclick: go }, 'Metti online');
    w.box.append(w.top('Mettere online la v' + ((O.d.version || 0) + 1) + '?'),
      el('ul', { class: 'ob-ul' }, ...ch.slice(0, 12).map((c) => el('li', null, c)), ch.length > 12 ? el('li', null, 'e altre ' + (ch.length - 12)) : null),
      hint('Si vede subito in Studio. Chi è a metà finisce con le domande di prima.'),
      todo ? hint('Le traduzioni che mancano le fa l’AI adesso.') : '',
      noteIn,
      w.foot(el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
    async function go() {
      ok.disabled = true;
      if (todo) {
        ok.textContent = 'Traduco…';
        const done = await trFill(trAll);
        if (!done && !(await askOk('Dove manca la traduzione si legge l’inglese o l’italiano.', { title: 'Mettere online lo stesso?', ok: 'Metti online' }))) { ok.disabled = false; ok.textContent = 'Metti online'; return; }
        if (!(await saveNow())) { w.close(); toast('La bozza non si è salvata: riprova'); return; }
        ok.textContent = 'Metti online';
      }
      try {
        const r = await sql('onboarding_publish', { base: O.base, note: noteIn.value.trim(), changes: ch.slice(0, 50) });
        O.base = r.base; O.draft = clone(r.online); O.dirty = false;
        if (O.d) { O.d.online = r.online; O.d.version = r.version; O.d.draft = r.online; O.d.base = r.base; }
        w.close(); toast('Online: v' + r.version);
        await fetchCfg(); MEM.clear(); PAINTED = ''; paint();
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
    load: async () => { await fetchCfg(); await fetchStats(); },
    render: (main) => paint(main),
    onGo: (v) => { if (v !== VIEW) { closeMenu(); closeFull(); if (O.dirty || O.saving) saveNow(); } },
  });
})();
