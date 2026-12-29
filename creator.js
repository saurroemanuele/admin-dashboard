// Sezione NoonFrame «Creator» (view `creator`, permesso `money`; 26 dic 2026): il programma creator.
// Schede: Candidature (arrivano dalla pagina Creator di Studio: Approva, Rifiuta, nota interna), Creator attivi (link, codice, numeri, pagamenti),
// Movimenti (le ultime commissioni).
// Server: rotte creator_apps e creator_app_save di admin_call (migrazione 20261226200000_creator_candidature di VODcut), affiliates e affiliate_save, e
// la funzione `affiliate`: op create fa il creator col suo codice sconto su Stripe, op setup_webhook collega Stripe. Approvare = prima create, poi
// creator_app_save approve col creator appena fatto. create, setup_webhook e affiliate_save vogliono un codice degli ultimi 15 minuti: lo chiede il
// server, la finestra la apre reauth(). Finché manca la migrazione (unknown_fn) la sezione dice «Non ancora online».
// Testi di chi si candida: sempre con el() (nodi di testo). Link solo https, il profilo solo verso instagram.com e tiktok.com.
(function () {
  'use strict';
  const VIEW = 'creator';
  const TITLE = 'Creator';
  SUB[TITLE] = 'Chi si candida, chi è attivo e quanto guadagna.';

  const TABS = [['cand', 'Candidature'], ['attivi', 'Creator attivi'], ['mov', 'Movimenti']];
  const NET = { instagram: 'Instagram', tiktok: 'TikTok' };
  const LANG = { it: 'italiano', en: 'inglese', fr: 'francese', de: 'tedesco', pt: 'portoghese', es: 'spagnolo' };
  const BASE = { pct: 15, months: 12, disc: 10 };   // le regole pubbliche del programma: il foglio parte da qui, poi si può alzare a una persona sola
  const linkOf = (code) => 'https://noonframe.com/?via=' + code.toLowerCase();   // lo apre la landing: conta il clic e porta a Studio
  const WHAT = { sub: 'Abbonamento', pack: 'Ricarica', reversal: 'Storno' };
  const ERR = {
    auth: 'Accesso scaduto: rientra nel pannello.', mfa_recent: 'Serve il codice a 6 cifre: riprova e scrivilo.', no_perm: 'Non hai il permesso per farlo.',
    missing: 'Non c’è più: aggiorna i dati.', bad_state: 'Nel frattempo è cambiata: aggiorna i dati.', bad_input: 'Qualcosa non torna: aggiorna i dati.',
    note_long: 'La nota è troppo lunga: al massimo 2.000 caratteri.', dup_open: 'La stessa persona si è già ricandidata: guarda quella nuova.',
    partner: 'Il creator non c’è più: aggiorna i dati.', partner_email: 'Quel codice è di un’altra persona.', partner_off: 'Il creator è fermo: riattivalo in «Creator attivi».',
    name: 'Scrivi il nome.', code: 'Il codice ha da 3 a 20 lettere o numeri.', code_taken: 'Codice già usato: scegline un altro.', email: 'L’email non è valida.',
    range: 'Commissione da 1 a 60, mesi da 1 a 120, sconto da 1 a 50.', nothing_due: 'Non c’è niente da pagare adesso.',
    email_taken: 'Questa email è già di un altro creator.', user_missing_or_taken: 'Non trovo questo account, oppure è già assegnato a un creator.',
    stripe_error: 'Stripe non ha accettato la richiesta. Riprova tra poco.', stripe_missing: 'Manca la chiave di Stripe sul server.', fn_missing: 'La funzione «affiliate» non risponde.',
    net: 'Non riesco a raggiungere il server. Riprova.', server: 'Qualcosa non è andato. Riprova tra poco.',
  };

  const pref = (k, d) => { try { return localStorage.getItem('nf.admin.creator.' + k) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem('nf.admin.creator.' + k, v); } catch (e) { /* */ } };
  const T = S.creator = { tab: pref('tab', 'cand'), apps: null, aff: null, err: '', off: false, q: '' };
  let MAIN = null, LIST = null, qT = 0, qN = 0;

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT', { useGrouping: 'always' });   // anche «2.150»: senza, l'italiano non mette il punto sotto i 10.000
  const money = (cents) => eur2((+cents || 0) / 100);
  const pctTxt = (v) => (+v || 0).toLocaleString('it-IT', { maximumFractionDigits: 2 }) + '%';
  const many = (n, one, more) => num(n) + ' ' + (+n === 1 ? one : more);
  const day = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: t.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }); };
  const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const clean = (s) => fold(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
  const fullName = (a) => [a.name, a.surname].filter(Boolean).join(' ');
  const intl = (type) => { try { return new Intl.DisplayNames(['it'], { type }); } catch (e) { return null; } };
  const REG = intl('region'), LNG = intl('language');
  const nameOf = (dn, code) => { try { return (dn && dn.of(code)) || code; } catch (e) { return code; } };
  const cap1 = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  // il profilo: solo https verso instagram.com o tiktok.com; il video: solo https. Mai utente o password nell'indirizzo («instagram.com@altro.it»)
  const PROF = /^(?:(?:www|m|vm)\.)?(?:instagram|tiktok)\.com$/;
  const safeUrl = (u, hosts) => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' && !x.username && !x.password && (!hosts || hosts.test(x.host)) ? x : null; } catch (e) { return null; } };
  const ext = (x, label, cls) => el('a', { class: cls || 'cp-a', href: x.href, target: '_blank', rel: 'noopener noreferrer' }, label);
  // il nome del profilo dall'indirizzo, quando si capisce (i link corti di TikTok e quelli a un post no)
  function handleOf(a) {
    const x = safeUrl(a.profile, PROF); if (!x || x.host.startsWith('vm.')) return '';
    const s = x.pathname.split('/').filter(Boolean);
    const h = (s[0] === 'stories' ? s[1] || '' : s[0] || '').replace(/^@/, '');
    return /^[A-Za-z0-9._]{2,30}$/.test(h) && !/^(p|t|tv|reel|reels|explore|accounts|direct|share|tag|music|discover)$/i.test(h) ? h : '';
  }
  const MAIL = /^[^@\s,;:<>()"\\]+@(?:[^@\s.,;:<>()"\\]+\.)+[^@\s.,;:<>()"\\]{2,}$/;
  const FINE = () => { try { return matchMedia('(pointer: fine)').matches; } catch (e) { return true; } };
  const copy = (txt, done) => { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast(done), () => toast(txt)); };

  // ------------------------------------------------------------------ dati
  // la funzione `affiliate` (create, setup_webhook). Se il server chiede il codice a 6 cifre: finestra del codice, poi si riprova una volta
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke('affiliate', { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context; let code = '';
      if (ctx && typeof ctx.json === 'function') { try { const j = await ctx.json(); code = (j && typeof j.error === 'string' && j.error) || ''; } catch (e) { /* */ } }
      if (gateOf(code) && !again && await reauth(gateOf(code))) return call(op, body, true);
      if (gateOf(code)) code = code === 'mfa_recent' ? 'mfa_recent' : 'auth';
      const st = ctx && ctx.status;
      throw { code: code || (st === 404 ? 'fn_missing' : st === 401 ? 'auth' : st >= 500 ? 'server' : 'net') };
    }
    return res.data;
  }
  // il codice dell'errore: quelli del database arrivano come messaggio di admin_call
  const codeOf = (e) => (e && e.code === 'db' ? String(e.message || '').trim() : (e && e.code) || '');
  const why = (e) => ERR[codeOf(e)] || ERR.server;
  const isOff = (e) => codeOf(e) === 'unknown_fn';

  async function fetchApps() {
    const me = ++qN;
    const r = await sql('creator_apps', T.q ? { q: T.q } : {});
    if (me !== qN) return false;   // nel frattempo si è cercato altro
    if (!r || !Array.isArray(r.open) || !Array.isArray(r.done)) throw { code: 'server' };
    T.apps = r;
    return true;
  }
  async function fetchAff() {
    const r = await sql('affiliates', {});
    if (!r || !Array.isArray(r.partners)) throw { code: 'server' };
    T.aff = r;
  }
  async function fetchAll(soft) {
    try { await Promise.all([fetchApps(), fetchAff()]); T.err = ''; T.off = false; } catch (e) {
      if (isOff(e)) { T.apps = T.aff = null; T.off = true; T.err = ''; return; }
      if (soft && T.apps && T.aff) return;   // restano i dati di prima
      T.apps = T.aff = null; T.off = false; T.err = why(e);
    }
  }
  const open = () => (T.apps && T.apps.open) || [];
  const done = () => (T.apps && T.apps.done) || [];
  const count = (k) => +((T.apps && T.apps.counts) || {})[k] || 0;
  const partners = () => (T.aff && T.aff.partners) || [];
  const active = () => partners().filter((p) => p.active).length;
  const dueAll = () => partners().reduce((s, p) => s + Math.max(0, +p.due_cents || 0), 0);
  // un'azione col suo pulsante: fermo mentre lavora, l'errore nella riga sotto
  async function run(btn, msg, fn) {
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = '';
    try { await fn(); return true; } catch (e) {
      if (isOff(e)) { T.off = true; T.apps = T.aff = null; paint(); return false; }
      if (msg && msg.isConnected) msg.textContent = why(e); else toast(why(e));
      if (['missing', 'bad_state', 'dup_open', 'partner'].includes(codeOf(e))) { await fetchAll(true); paint(); }
      return false;
    } finally { if (btn && btn.isConnected) btn.disabled = false; }
  }
  const errLine = () => el('p', { class: 'cp-err', role: 'alert' });

  // ------------------------------------------------------------------ pagina
  function paint() {
    if (S.view !== VIEW || !MAIN) return;
    if (!TABS.some(([k]) => k === T.tab)) T.tab = 'cand';
    const body = el('div', { class: 'ov cp' });
    const ready = !T.off && T.apps && T.aff;
    rc(MAIN, head(TITLE, ready ? numbers() : null), el('div', { class: 'body' }, body));
    LIST = null;
    if (T.off) rc(body, el('section', { class: 'cp-off' }, el('h2', null, 'Non ancora online'), el('p', null, 'Arriva con la pagina Creator di Studio.')));
    else if (T.err) rc(body, el('div', { class: 'err' }, T.err));
    else if (!ready) rc(body, el('div', { class: 'loading' }, 'Caricamento…'));
    else {
      rc(body, tabs(), { cand: candPane, attivi: activePane, mov: movesPane }[T.tab]());
      const t = body.querySelector('.cp-tabs'), b = t && t.querySelector('[aria-pressed="true"]');
      if (b && t.scrollWidth > t.clientWidth) t.scrollLeft = b.offsetLeft - t.offsetLeft - 20;   // schermi stretti: la scheda aperta si vede sempre
    }
  }
  function go_(tab) { T.tab = tab; keep('tab', tab); paint(); }
  function numbers() {
    const n = (v, label, tab) => el('button', { class: 'cp-n', type: 'button', onclick: () => go_(tab) }, el('b', null, v), el('span', null, label));
    return el('div', { class: 'cp-ns' }, n(num(count('nuova')), 'da decidere', 'cand'), n(num(active()), active() === 1 ? 'attivo' : 'attivi', 'attivi'), dueAll() > 0 ? n(money(dueAll()), 'da pagare', 'attivi') : null);
  }
  function tabs() {
    const c = { cand: count('nuova'), attivi: active() };
    return el('div', { class: 'seg cp-tabs', role: 'group', 'aria-label': 'Scheda' }, ...TABS.map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': String(T.tab === k), onclick: () => { if (T.tab !== k) go_(k); } }, l, c[k] ? [' ', el('i', null, num(c[k]))] : null)));
  }
  const empty = (t, s) => el('section', { class: 'cp-empty' }, el('b', null, t), s ? el('p', null, s) : null);

  // ------------------------------------------------------------------ candidature
  function candPane() {
    const all = count('nuova') + count('approvata') + count('rifiutata');
    if (!all && !T.q) return empty('Nessuna candidatura', 'Arrivano dalla pagina Creator di Studio.');
    LIST = el('div', { class: 'cp-pane' });
    paintList();
    const q = all > 6 || T.q ? el('input', { class: 'search cp-q', type: 'search', placeholder: 'Cerca nome, email o profilo', 'aria-label': 'Cerca una candidatura', value: T.q, maxlength: '80',
      oninput: (e) => { T.q = e.target.value.trim(); clearTimeout(qT); qT = setTimeout(async () => { try { if (await fetchApps()) paintList(); } catch (er) { toast(why(er)); } }, 350); } }) : null;
    return el('div', { class: 'cp-pane' }, q, LIST);
  }
  function paintList() {
    if (!LIST) return;
    const O = open(), D = done(), total = (T.apps && T.apps.done_total) || 0;
    const more = el('button', { class: 'btn', type: 'button', onclick: () => run(more, null, async () => {
      const r = await sql('creator_apps', { q: T.q || undefined, offset: done().length });
      const seen = new Set(done().map((x) => x.id));
      T.apps.done = done().concat((r.done || []).filter((x) => !seen.has(x.id))); T.apps.done_total = r.done_total; paintList();
    }) }, 'Mostra altre');
    rc(LIST,
      O.length ? el('div', { class: 'cp-grid' }, ...O.map(card)) : el('p', { class: 'cp-none' }, T.q ? 'Nessuna candidatura nuova con queste parole.' : 'Niente da decidere.'),
      D.length ? el('section', { class: 'cp-done' }, el('h2', null, 'Già decise'), el('div', { class: 'cp-list' }, ...D.map(row))) : null,
      D.length && D.length < total ? el('div', { class: 'cp-more' }, more) : null);
  }
  const profile = (a) => { const x = safeUrl(a.profile, PROF), h = handleOf(a); return x ? ext(x, h ? '@' + h : 'Profilo') : el('span', null, 'Profilo non valido'); };
  function facts(a, full_) {
    const v = safeUrl(a.video);
    const rows = [
      ['Paese', nameOf(REG, a.country)],
      ['Lingue', (a.langs || []).map((l) => nameOf(LNG, l)).join(', ')],
      ['Video', v ? ext(v, v.host.replace(/^www\./, '')) : null],
      ['Email', a.email],
      ['Account', a.blocked ? el('span', { class: 'cp-bad' }, 'Bloccato') : a.account ? 'Ha un account NoonFrame' : null],
      ['Prima', a.before ? (a.before.status === 'approvata' ? 'Già approvata' : 'Già rifiutata') + (a.before.at ? ' il ' + day(a.before.at) : '') : null],
      full_ ? ['Inviata', day(a.created_at)] : null,
      full_ ? ['Codice', a.code] : null,
    ].filter((r) => r && r[1]);
    return el('dl', { class: 'cp-dl' }, ...rows.flatMap(([k, x]) => [el('dt', null, k), el('dd', null, x)]));
  }
  // l'idea: le prime righe, con «Leggi tutto» quando è lunga
  function idea(a) {
    const p = el('p', { class: 'cp-idea' }, a.idea);
    if (String(a.idea).length < 240 && String(a.idea).split('\n').length < 5) return p;
    const b = el('button', { class: 'cp-a cp-rd', type: 'button', 'aria-expanded': 'false', onclick: () => {
      const on = p.classList.toggle('all'); b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Mostra meno' : 'Leggi tutto';
    } }, 'Leggi tutto');
    return el('div', { class: 'cp-ib' }, p, b);
  }
  // nota interna: si scrive sul posto, si salva col suo pulsante. Restituisce il riquadro e il pulsante che lo apre
  function note(a, msg) {
    const box = el('div', { class: 'cp-note' });
    const btn = el('button', { class: 'btn ghost cp-nb', type: 'button', onclick: () => edit() }, 'Nota');
    const show = () => { rc(box, a.note ? el('p', null, a.note) : null); btn.hidden = false; };
    const edit = () => {
      const ta = el('textarea', { class: 'search', rows: '3', maxlength: '2000', 'aria-label': 'Nota interna', placeholder: 'La vede solo il team' }); ta.value = a.note || '';
      const save = el('button', { class: 'btn sm', type: 'button', onclick: () => run(save, msg, async () => {
        const r = await sql('creator_app_save', { op: 'note', id: a.id, note: ta.value });
        a.note = r.app.note; show(); toast(a.note ? 'Nota salvata' : 'Nota tolta'); btn.focus();
      }) }, 'Salva');
      rc(box, ta, el('div', { class: 'cp-nf' }, save, el('button', { class: 'btn sm ghost', type: 'button', onclick: () => { show(); btn.focus(); } }, 'Annulla')));
      btn.hidden = true; ta.focus();
    };
    show();
    return [box, btn];
  }
  function card(a) {
    const msg = errLine();
    const [nb, nbtn] = note(a, msg);
    const upd = new Date(a.updated_at) - new Date(a.created_at) > 60e3;
    return el('article', { class: 'cp-c', 'data-id': a.id },
      el('header', { class: 'cp-h' },
        el('div', { class: 'cp-who' }, el('h3', null, fullName(a)), el('p', null, profile(a), ' · ' + (NET[a.platform] || '') + ' · ' + (upd ? 'aggiornata ' + when(a.updated_at) : when(a.created_at)))),
        el('div', { class: 'cp-fol' }, el('b', null, num(a.followers)), el('span', null, 'follower'))),
      idea(a), facts(a), nb, msg,
      el('div', { class: 'cp-act' }, nbtn, el('span', { class: 'grow' }),
        el('button', { class: 'btn ghost cp-red', type: 'button', onclick: () => rejectWin(a) }, 'Rifiuta'),
        el('button', { class: 'btn primary', type: 'button', onclick: () => approveWin(a) }, 'Approva')));
  }
  const status = (a) => (a.status === 'approvata' ? el('span', { class: 'cp-ok' }, 'Approvata' + (a.partner_code ? ' · ' + a.partner_code : '')) : el('span', { class: 'cp-dim' }, 'Rifiutata'));
  function row(a) {
    const h = handleOf(a);
    return el('button', { class: 'cp-r', type: 'button', onclick: () => detailWin(a) },
      el('span', { class: 'cp-rm' }, el('b', null, fullName(a)), el('small', null, [h ? '@' + h : NET[a.platform], num(a.followers) + ' follower', nameOf(REG, a.country)].filter(Boolean).join(' · '))),
      el('span', { class: 'cp-rs' }, status(a), el('small', null, [day(a.decided_at), a.decided_by].filter(Boolean).join(' · '))));
  }

  // ------------------------------------------------------------------ finestre
  function win(label, cls) {
    const prev = document.activeElement;
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); try { if (prev && prev.isConnected) prev.focus(); } catch (e) { /* */ } };
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) { e.preventDefault(); close(); } };
    const box = el('div', { class: 'modal ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.addEventListener('keydown', esc);
    document.body.append(bg);
    const top = (title, sub) => el('div', { class: 'row cp-wh' }, el('div', { class: 'grow cp-wt' }, el('h2', null, title), sub || null), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close }));
    return { box, close, top };
  }

  // un campo dei fogli: numero con minimo e massimo, Invio preme il pulsante del foglio
  const numIn = (v, min, max, enter) => el('input', { class: 'search', autocomplete: 'off', type: 'number', inputmode: 'decimal', value: String(v), min: String(min), max: String(max), step: 'any', onkeydown: enter });
  const fld = (label, input, hint) => el('label', { class: 'fld cp-fld' }, el('span', null, label), input, hint || null);

  // il codice proposto: dal nome del profilo, altrimenti dal nome; se c'è già, con un numero in fondo
  function propose(a) {
    const used = new Set(partners().map((p) => p.code));
    let b = clean(handleOf(a)); if (b.length < 3) b = clean(fullName(a)); if (b.length < 3) b = 'CREATOR';
    if (!used.has(b)) return b;
    for (let i = 2; i < 100; i++) { const c = b.slice(0, 20 - String(i).length) + i; if (!used.has(c)) return c; }
    return b;
  }
  // Approva: prima il creator con la funzione affiliate (codice sconto su Stripe), poi la candidatura. Se il secondo passo non riesce il creator c'è
  // già: si riprova solo quello. Se questa email ha già un codice, si usa quello.
  function approveWin(a) {
    const w = win('Approva la candidatura', 'cp-win');
    const msg = errLine();
    const has = partners().find((p) => String(p.email || '').trim().toLowerCase() === a.email);
    const mail = el('p', { class: 'cp-hint' }, 'Riceve un’email in ' + (LANG[a.lang] || 'inglese') + ' con il link, il codice e le regole.');
    const finish = async (partner) => {
      await sql('creator_app_save', { op: 'approve', id: a.id, partner });
      w.close(); toast('Approvata'); await fetchAll(true); paint();
    };
    if (has) {
      const ok = el('button', { class: 'btn primary', type: 'button', disabled: has.active ? null : true, onclick: () => run(ok, msg, () => finish(has.id)) }, 'Approva');
      rc(w.box, w.top('Approva ' + fullName(a)),
        el('div', { class: 'cp-has' }, el('b', null, has.code), el('span', null, terms(has))),
        el('p', { class: 'cp-hint' }, has.active ? 'Questa email ha già un codice: la candidatura si collega a quello.' : 'Questa email ha già un codice, ma è fermo: riattivalo in «Creator attivi».'),
        has.active ? mail : null, msg,
        el('div', { class: 'row cp-wf' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
      ok.focus();
      return;
    }
    let made = '';   // il creator appena creato
    const f = codeForm(() => ok, msg, fullName(a).slice(0, 80), propose(a));
    const ok = el('button', { class: 'btn primary', type: 'button', onclick: () => {
      const v = made ? null : f.check(a.email); if (!made && !v) return;
      run(ok, msg, async () => {
        if (!made) { made = (await makeCreator(v, f.code)).id; f.lock(); }
        try { await finish(made); } catch (e) {
          await fetchAff().catch(() => { /* il creator nuovo si vede al prossimo aggiornamento */ });
          msg.textContent = 'Il codice c’è, ma la candidatura non è aggiornata. ' + why(e) + ' Premi di nuovo «Approva».';
        }
      });
    } }, 'Approva');
    rc(w.box, w.top('Approva ' + fullName(a), el('p', null, profile(a), ' · ' + num(a.followers) + ' follower')),
      el('div', { class: 'cp-form' }, ...f.rows), mail, msg,
      el('div', { class: 'row cp-wf' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
    if (FINE()) { f.code.focus(); f.code.select(); } else w.box.focus();   // col dito la tastiera coprirebbe il foglio
  }
  // il creator col suo codice sconto su Stripe. La risposta può essersi persa dopo la creazione: se con questa email e questo codice c'è, si va avanti
  async function makeCreator(v, code) {
    try { return await call('create', v); } catch (e) {
      if (['net', 'server', 'code_taken'].includes(codeOf(e))) await fetchAff().catch(() => { /* resta l'errore di prima */ });
      const p = partners().find((x) => x.code === v.code && String(x.email || '').trim().toLowerCase() === v.email);
      if (!p) { if (codeOf(e) === 'code_taken') code.focus(); throw e; }
      return p;
    }
  }
  // un creator senza candidatura: qualcuno che conosci già. Nessuna email parte da qui
  function addWin() {
    const w = win('Aggiungi creator', 'cp-win');
    const msg = errLine();
    const mail = el('input', { class: 'search', type: 'email', inputmode: 'email', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '200', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) ok.click(); } } });
    let own = false;   // il codice scritto a mano non cambia più col nome
    const f = codeForm(() => ok, msg, '', '');
    f.name.addEventListener('input', () => { if (own) return; f.code.value = f.name.value.trim() ? propose({ name: f.name.value, profile: '' }) : ''; f.preview(); });
    f.code.addEventListener('input', () => { own = !!f.code.value; });
    const ok = el('button', { class: 'btn primary', type: 'button', onclick: () => {
      const e = mail.value.trim().toLowerCase();
      if (!f.name.value.trim()) { msg.textContent = ERR.name; f.name.focus(); return; }
      if (!MAIL.test(e)) { msg.textContent = ERR.email; mail.focus(); return; }
      if (partners().some((p) => String(p.email || '').trim().toLowerCase() === e)) { msg.textContent = ERR.email_taken; mail.focus(); return; }
      const v = f.check(e); if (!v) return;
      run(ok, msg, async () => {
        await makeCreator(v, f.code);
        w.close(); T.tab = 'attivi'; keep('tab', 'attivi'); await fetchAll(true); paint();
        copy(linkOf(v.code), 'Creato. Il suo link è copiato');
      });
    } }, 'Aggiungi');
    rc(w.box, w.top('Aggiungi creator'),
      el('div', { class: 'cp-form' }, f.rows[0], fld('Email', mail, el('small', { class: 'cp-help' }, 'Quella con cui entra in NoonFrame: così vede i suoi numeri nella pagina Creator.')), ...f.rows.slice(1)),
      el('p', { class: 'cp-hint' }, 'Non parte nessuna email: il link glielo mandi tu.'), msg,
      el('div', { class: 'row cp-wf' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
    if (FINE()) f.name.focus(); else w.box.focus();
  }
  // i campi di un codice nuovo, con i controlli del server
  function codeForm(okOf, msg, name0, code0) {
    const enter = (e) => { if (e.key === 'Enter') { e.preventDefault(); const ok = okOf(); if (!ok.disabled) ok.click(); } };
    const inp = (o) => el('input', { class: 'search', autocomplete: 'off', onkeydown: enter, ...o });
    const name = inp({ value: name0, maxlength: '80' });
    const code = inp({ class: 'search cp-code', value: code0, maxlength: '20', spellcheck: 'false', autocapitalize: 'characters', 'aria-describedby': 'cpLink', oninput: () => preview() });
    const n = (v, min, max) => numIn(v, min, max, enter);
    const pct = n(BASE.pct, 1, 60), months = n(BASE.months, 1, 120), disc = n(BASE.disc, 1, 50);
    const link = el('small', { class: 'cp-help', id: 'cpLink' });
    const preview = () => { const c = clean(code.value); link.textContent = partners().some((p) => p.code === c) ? ERR.code_taken : c.length < 3 ? ERR.code : linkOf(c).replace('https://', ''); };
    const check = (email) => {
      const v = { name: name.value.trim(), email, code: clean(code.value), pct: +pct.value, months: +months.value, discount_pct: +disc.value };
      const stop = (k, i) => { msg.textContent = ERR[k]; i.focus(); return null; };
      if (!v.name) return stop('name', name);
      if (v.code.length < 3) return stop('code', code);
      if (partners().some((p) => p.code === v.code)) return stop('code_taken', code);
      if (!(v.pct >= 1 && v.pct <= 60)) return stop('range', pct);
      if (!(Number.isInteger(v.months) && v.months >= 1 && v.months <= 120)) return stop('range', months);
      if (!(Number.isInteger(v.discount_pct) && v.discount_pct >= 1 && v.discount_pct <= 50)) return stop('range', disc);
      return v;
    };
    preview();
    return { name, code, preview, check, lock: () => [name, code, pct, months, disc].forEach((i) => { i.disabled = true; }),
      rows: [fld('Nome', name), fld('Codice', code, link), el('div', { class: 'cp-3' }, fld('Commissione %', pct), fld('Mesi', months), fld('Sconto %', disc))] };
  }
  function rejectWin(a) {
    const w = win('Rifiuta la candidatura', 'ask cp-ask');
    const msg = errLine();
    let mail = true;
    const sw = el('button', { class: 'tgl cp-tgl', type: 'button', role: 'switch', 'aria-checked': 'true', onclick: () => { mail = !mail; sw.setAttribute('aria-checked', String(mail)); } },
      el('span', null, 'Avvisa per email', el('small', null, 'Poche righe gentili, in ' + (LANG[a.lang] || 'inglese') + '.')), el('i', { 'aria-hidden': 'true' }));
    const no = el('button', { class: 'btn danger', type: 'button', onclick: () => run(no, msg, async () => {
      await sql('creator_app_save', { op: 'reject', id: a.id, mail });
      w.close(); toast('Rifiutata'); await fetchAll(true); paint();
    }) }, 'Rifiuta');
    rc(w.box, el('h2', null, 'Rifiutare ' + fullName(a) + '?'), sw, msg, el('div', { class: 'row ask-f' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), no));
    no.focus();
  }
  function detailWin(a) {
    const w = win('Candidatura', 'cp-win');
    const msg = errLine();
    const [nb, nbtn] = note(a, msg);
    const p = partners().find((x) => x.id === a.partner);
    const re = a.status === 'rifiutata' || !a.partner ? el('button', { class: 'btn', type: 'button', onclick: () => run(re, msg, async () => {
      await sql('creator_app_save', { op: 'reopen', id: a.id });
      w.close(); toast('Riaperta'); await fetchAll(true); paint();
    }) }, 'Riapri') : null;
    rc(w.box, w.top(fullName(a), el('p', null, status(a), a.decided_at ? ' · ' + [day(a.decided_at), a.decided_by].filter(Boolean).join(' · ') : null)),
      el('p', { class: 'cp-pl' }, profile(a), ' · ' + (NET[a.platform] || '') + ' · ' + num(a.followers) + ' follower'),
      el('p', { class: 'cp-idea all' }, a.idea), facts(a, true), nb, msg,
      el('div', { class: 'row cp-wf' }, nbtn, el('span', { class: 'grow' }), re,
        p ? el('button', { class: 'btn', type: 'button', onclick: () => { w.close(); go_('attivi'); } }, 'Vai ai suoi numeri') : null));
  }

  // ------------------------------------------------------------------ creator attivi
  const terms = (p) => pctTxt(p.pct) + ' per ' + many(p.months, 'mese', 'mesi') + ' · sconto ' + pctTxt(p.discount_pct);
  // senza il collegamento con Stripe le commissioni non si registrano: si vede qui e nei movimenti
  function stripeLine() {
    if (!T.aff || T.aff.webhook !== false) return null;
    const msg = errLine();
    const b = el('button', { class: 'cp-a', type: 'button', onclick: () => run(b, msg, async () => {
      if (!(await askOk('Crea su Stripe il collegamento che registra le commissioni. Si fa una volta sola.', { title: 'Collegare Stripe?', ok: 'Collega' }))) return;
      await call('setup_webhook'); toast('Stripe collegato'); await fetchAll(true); paint();
    }) }, 'Collega');
    return el('div', { class: 'cp-warn' }, el('p', null, 'Stripe non risulta collegato: le commissioni non si registrano. ', b), msg);
  }
  function activePane() {
    const L = partners().slice().sort((x, y) => (y.active ? 1 : 0) - (x.active ? 1 : 0) || (+y.due_cents || 0) - (+x.due_cents || 0));
    const add = el('div', { class: 'cp-add' }, el('button', { class: 'btn', type: 'button', onclick: addWin }, 'Aggiungi creator'));
    if (!L.length) return el('div', { class: 'cp-pane' }, stripeLine(), empty('Nessun creator', 'Approva una candidatura, oppure aggiungi qualcuno che conosci.'), add);
    return el('div', { class: 'cp-pane' }, stripeLine(), add, el('div', { class: 'cp-ps' }, ...L.map(person)));
  }
  // dove mandargli i soldi: lo scrive lui nella pagina Creator di Studio. Prima della migrazione 20261229080000 il campo non arriva e la riga non c'è
  const MINPAY = 2500;   // sotto questa cifra si aspetta il mese dopo (regole del programma)
  const payTo = (p) => { const d = p.payout; return !d || !d.to ? null : d.kind === 'iban' ? { how: 'IBAN', to: String(d.to), who: String(d.holder || '') } : { how: 'PayPal', to: String(d.to), who: '' }; };
  const hasPay = (p) => 'payout' in p;
  function payLine(p) {
    if (!hasPay(p)) return null;
    const d = payTo(p);
    return el('p', { class: 'cp-to' }, el('span', null, 'Dove pagarlo'), d ? el('b', null, d.how + ' ' + d.to + (d.who ? ' · ' + d.who : '')) : el('i', null, 'Non l’ha ancora scritto'),
      d && p.payout_at ? el('small', null, 'dal ' + day(p.payout_at)) : null,
      d ? el('button', { class: 'cp-a', type: 'button', 'aria-label': 'Copia ' + d.how + ' di ' + p.name, onclick: () => copy(d.to, d.how + ' copiato') }, 'Copia') : null);
  }
  // un cliente arrivato da lui senza link né codice: si assegna a mano, le commissioni valgono dai prossimi pagamenti
  function assignWin(p) {
    const w = win('Assegna un cliente', 'ask cp-ask');
    const msg = errLine();
    const mail = el('input', { class: 'search', type: 'email', inputmode: 'email', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '200', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) ok.click(); } } });
    const ok = el('button', { class: 'btn primary', type: 'button', onclick: () => {
      const e = mail.value.trim();
      if (!MAIL.test(e)) { msg.textContent = ERR.email; mail.focus(); return; }
      run(ok, msg, async () => { T.aff = await sql('affiliate_save', { op: 'assign', id: p.id, email: e }); w.close(); toast('Assegnato a ' + p.name); paint(); });
    } }, 'Assegna');
    rc(w.box, el('h2', null, 'Assegna un cliente a ' + p.name), el('p', { class: 'cp-help' }, 'Per chi è arrivato da lui ma ha scordato il link o il codice. Conta dai prossimi pagamenti.'),
      fld('Email del cliente', mail), msg, el('div', { class: 'row ask-f' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
    if (FINE()) mail.focus(); else w.box.focus();
  }
  function person(p) {
    const msg = errLine();
    const due = +p.due_cents || 0;
    const cells = [['Clic', num(p.clicks)], ['Iscritti', num(p.signups)], ['Abbonati', num(p.active_subs)], ['Incasso netto', money(p.revenue_cents), '', 'Senza IVA'], ['Guadagnato', money(p.earned_cents)],
      ['Da pagare', money(due), due > 0 ? 'due' : ''], ['In attesa', money(p.waiting_cents)], ['Pagato', money(p.paid_cents)]];
    const sw = el('button', { class: 'cp-sw', type: 'button', role: 'switch', 'aria-checked': String(!!p.active), 'aria-label': 'Attivo', onclick: () => run(sw, msg, () => setActive(p)) },
      el('span', null, p.active ? 'Attivo' : 'Fermo'), el('i', { 'aria-hidden': 'true' }));
    const pay = due > 0 ? el('button', { class: 'btn primary', type: 'button', onclick: () => run(pay, msg, () => markPaid(p)) }, 'Segna come pagato') : null;
    return el('article', { class: 'cp-p' + (p.active ? '' : ' off'), 'data-code': p.code },
      el('header', { class: 'cp-h' }, el('div', { class: 'cp-who' }, el('h3', null, p.name), el('p', { class: 'cp-l2' }, el('span', null, terms(p), ' ', el('button', { class: 'cp-a cp-ch', type: 'button', 'aria-label': 'Cambia i dati di ' + p.name, onclick: () => termsWin(p) }, 'Cambia')), ' ', p.email ? el('span', null, p.email) : null)), sw),
      el('dl', { class: 'cp-nums' }, ...cells.map(([k, v, c, tip]) => el('div', { class: c || null, title: tip || null }, el('dt', null, k), el('dd', null, v)))),
      payLine(p), msg,
      el('div', { class: 'cp-act' }, el('b', { class: 'cp-cd' }, p.code),
        el('button', { class: 'btn ghost', type: 'button', onclick: () => copy(linkOf(p.code), 'Link copiato') }, 'Copia link'),
        el('button', { class: 'btn ghost', type: 'button', onclick: () => copy(p.code, 'Codice copiato') }, 'Copia codice'),
        el('button', { class: 'btn ghost', type: 'button', onclick: () => assignWin(p) }, 'Assegna un cliente'),
        el('span', { class: 'grow' }), pay));
  }
  // commissione, mesi ed email di una persona sola. Lo sconto no: sta nel codice su Stripe, per cambiarlo serve un codice nuovo.
  // Il server usa la percentuale di quel momento: le commissioni già registrate restano com'erano, dai prossimi pagamenti (rinnovi compresi) vale la nuova
  function termsWin(p) {
    const w = win('Cambia i dati', 'ask cp-ask');
    const msg = errLine();
    const enter = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) ok.click(); } };
    const pct = numIn(+p.pct, 1, 60, enter), months = numIn(+p.months, 1, 120, enter);
    const mail0 = String(p.email || '').trim(), mail = hasPay(p) ? el('input', { class: 'search', type: 'email', inputmode: 'email', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '200', value: mail0, onkeydown: enter,
      oninput: () => { warn.hidden = !changed(); } }) : null;
    const changed = () => !!mail && mail.value.trim().toLowerCase() !== mail0.toLowerCase();
    const warn = el('small', { class: 'cp-help', hidden: true }, 'La pagina Creator passa a chi entra con questa email, e i dati per pagarlo vanno riscritti.');
    const ok = el('button', { class: 'btn primary', type: 'button', onclick: () => {
      const v = { pct: +pct.value, months: +months.value };
      if (!(v.pct >= 1 && v.pct <= 60)) { msg.textContent = 'Commissione da 1 a 60.'; pct.focus(); return; }
      if (!(Number.isInteger(v.months) && v.months >= 1 && v.months <= 120)) { msg.textContent = 'Mesi da 1 a 120.'; months.focus(); return; }
      const terms0 = v.pct === +p.pct && v.months === +p.months;
      if (changed()) { v.email = mail.value.trim().toLowerCase(); if (!MAIL.test(v.email)) { msg.textContent = ERR.email; mail.focus(); return; } } else if (terms0) { w.close(); return; }
      run(ok, msg, async () => {
        T.aff = await sql('affiliate_save', { op: 'update', id: p.id, ...v });
        w.close(); toast(terms0 ? 'Email cambiata' : 'Ora ' + pctTxt(v.pct) + ' per ' + many(v.months, 'mese', 'mesi')); paint();
      });
    } }, 'Salva');
    rc(w.box, el('h2', null, p.name), el('p', { class: 'cp-help' }, 'La commissione vale dai prossimi pagamenti, rinnovi compresi. Se la abbassi, avvisalo per email 15 giorni prima.'),
      el('div', { class: 'cp-2' }, fld('Commissione %', pct), fld('Mesi', months)), mail ? fld('Email', mail, warn) : null, msg,
      el('div', { class: 'row ask-f' }, el('button', { class: 'btn', type: 'button', onclick: w.close }, 'Annulla'), ok));
    if (FINE()) { pct.focus(); pct.select(); } else w.box.focus();
  }
  async function setActive(p) {
    // fermare non tocca Stripe: il codice sconto continua a valere per chi lo usa, ma al creator non va più niente, nemmeno sui rinnovi
    if (p.active && !(await askOk('Il link smette di funzionare e non guadagna più, nemmeno sui rinnovi. Il codice sconto su Stripe resta valido.', { title: 'Fermare ' + p.name + '?', ok: 'Ferma', danger: true }))) return;
    T.aff = await sql('affiliate_save', { op: 'update', id: p.id, active: !p.active });
    toast(p.active ? 'Fermato' : 'Attivo'); paint();
  }
  // i numeri si rileggono prima di chiedere conferma: nel frattempo può essere maturato altro, e il server segna pagato tutto quello che è maturato
  async function markPaid(p) {
    await fetchAff();
    const now = partners().find((x) => x.id === p.id), due = now ? +now.due_cents || 0 : 0;
    if (due <= 0) { paint(); throw { code: 'nothing_due' }; }
    const d = payTo(now), text = ['Fallo solo dopo aver mandato i soldi: ' + money(due) + ' a ' + p.name + (d ? ' su ' + d.how + ' ' + d.to : '') + '.'];
    if (hasPay(now) && !d) text.push('Non ha ancora scritto dove essere pagato.');
    if (due < MINPAY) text.push('Di regola si paga da ' + money(MINPAY) + ' in su.');
    if (hasPay(now) && now.email) text.push('Gli arriva un’email.');
    if (!(await askOk(text.join(' '), { title: 'Segnare come pagato?', ok: 'Segna ' + money(due) }))) { paint(); return; }
    const r = await sql('affiliate_save', { op: 'pay', id: p.id });
    T.aff = r;
    paint();
    if (+r.paid_cents !== due) await askOk('Sono stati segnati ' + money(r.paid_cents) + ' invece di ' + money(due) + ': nel frattempo è cambiato qualcosa. Controlla quanto hai mandato.', { title: 'Importo diverso', ok: 'Ho capito', no: 'Chiudi' });
    else toast('Segnati ' + money(due));
  }

  // ------------------------------------------------------------------ movimenti
  function movesPane() {
    const L = (T.aff && T.aff.recent) || [];
    if (!L.length) return el('div', { class: 'cp-pane' }, stripeLine(), empty('Nessun movimento', 'Le commissioni arrivano qui quando qualcuno paga un abbonamento.'));
    const state = (m) => {
      const rev = m.kind === 'reversal';
      if (m.status === 'paid') return [rev ? 'Scalato' : 'Pagato', m.paid_at ? ' il ' + day(m.paid_at) : ''].join('');
      if (new Date(m.available_at) > new Date()) return 'In attesa fino al ' + day(m.available_at);
      return rev ? 'Da scalare' : 'Da pagare';
    };
    return el('div', { class: 'cp-pane' }, stripeLine(), el('div', { class: 'cp-tw' }, el('table', { class: 'cp-t' },
      el('thead', null, el('tr', null, ...['Quando', 'Creator', 'Cosa', 'Incasso netto', 'Commissione', 'Stato'].map((h, i) => el('th', { scope: 'col', class: i === 3 || i === 4 ? 'r' : null, title: i === 3 ? 'Senza IVA' : null }, h)))),
      el('tbody', null, ...L.map((m) => el('tr', { class: m.kind === 'reversal' ? 'rev' : null },
        el('td', { class: 'q' }, day(m.created_at)),
        el('td', { class: 'w' }, el('b', null, m.partner_name), el('small', null, m.code)),
        el('td', { class: 'k' }, (WHAT[m.kind] || m.kind) + (m.kind === 'reversal' && m.note ? ' · ' + m.note : '')),
        el('td', { class: 'r a' }, m.kind === 'reversal' ? '—' : money(m.amount_cents)),
        el('td', { class: 'r c' }, el('b', null, money(m.commission_cents)), m.kind === 'reversal' ? null : el('small', null, pctTxt(m.pct))),
        el('td', { class: 's' }, state(m))))))));
  }

  EXT.push({
    match: (v) => v === VIEW,
    allowed: () => CAN('money'),
    load: async (v, force) => { if (force || !T.apps || !T.aff) await fetchAll(); },
    // l'aggiornamento da solo non cancella una nota che si sta scrivendo
    render: (main) => { MAIN = main; if (!main.querySelector('.cp-note textarea')) paint(); },
    onGo: (v) => { if (v !== VIEW) { clearTimeout(qT); LIST = null; } },
  });
})();
