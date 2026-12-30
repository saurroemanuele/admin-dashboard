// Sezione NoonFrame «Video della community» (view `community`, solo il proprietario; 25 dic 2026).
// Emanuele: come Pollo AI ogni generazione di Studio ha «Pubblico» e «Proteggi la copia»; i video pubblici arrivano qui, lui li guarda e con un
// clic li mette in Studio, li scarta o li scarica per ripubblicarli sulle pagine social di NoonFrame («così possiamo ripubblicare i video in
// pagina direttamente… sarà un effetto catena»). Niente va in Studio da solo; i lavori con foto o video caricati non sono mai pubblici.
// Contratto con il server (25 dic 2026): funzione `trend`, op shared_state, shared_pick (codice degli ultimi 15 minuti), shared_discard,
// shared_remove (codice), shared_settings_save (codice), shared_download (link firmato di 5 minuti). Impostazione `condivisi` in admin_api.settings.
// Finché `trend` non conosce queste op (400 «op») o non c'è (404) o manca la migrazione (not_ready), la sezione dice «Non ancora online».
// Testi degli utenti (prompt): sempre con el() (nodi di testo), mai innerHTML. Video e copertine solo dallo storage del nostro progetto (SB_URL,
// già nella CSP). Mai nomi, email o id di persone: il server manda al massimo `who`, un'impronta corta.
(function () {
  'use strict';
  const VIEW = 'community';
  const TITLE = 'Video della community';
  SUB[TITLE] = 'I video che gli utenti di Studio hanno reso pubblici.';
  const FN = 'trend';

  const TABS = [['coda', 'Da controllare'], ['online', 'In Studio'], ['regole', 'Regole']];
  const KIND = { video: 'Video', image: 'Foto', audio: 'Audio' };
  const PARAM = { aspect_ratio: 'Formato', duration: 'Durata', resolution: 'Risoluzione', quality: 'Qualità', image_size: 'Misura', size: 'Misura', style: 'Stile' };
  // op che il server di prima non conosce: la sezione non è ancora online
  const OFF = ['fn_missing', 'not_ready', 'op', 'bad_op'];
  const ERR = {
    auth: 'Accesso scaduto: rientra nel pannello.', mfa_recent: 'Serve il codice a 6 cifre: riprova e scrivilo.', no_perm: 'Solo il proprietario.',
    missing: 'Non c’è più: aggiorna i dati.', not_found: 'Non c’è più: aggiorna i dati.', gone: 'Non c’è più: aggiorna i dati.',
    state: 'Nel frattempo è cambiato: aggiorna i dati.', not_public: 'Chi l’ha creato l’ha tolto dai pubblici.', private: 'Chi l’ha creato l’ha tolto dai pubblici.',
    blocked: 'Bloccato dai controlli: non va in Studio.', takedown: 'Tolto dai controlli: non va in Studio.',
    files: 'Ha foto o video caricati: non va in Studio.', has_files: 'Ha foto o video caricati: non va in Studio.', inputs: 'Ha foto o video caricati: non va in Studio.',
    copy: 'Non riesco a copiare il file. Riprova.', copy_failed: 'Non riesco a copiare il file. Riprova.', storage: 'Non riesco a copiare il file. Riprova.',
    no_file: 'Il file non c’è più.', bad_input: 'Qualcosa non torna: aggiorna i dati.', bad_url: 'Il link per scaricare non è valido. Riprova.',
    server: 'Qualcosa non è andato. Riprova tra poco.', timeout: 'Riprova tra poco.', net: 'Non riesco a raggiungere il server. Riprova.',
  };

  const pref = (k, d) => { try { return localStorage.getItem('nf.admin.community.' + k) ?? d; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem('nf.admin.community.' + k, v); } catch (e) { /* */ } };
  const T = S.community = { tab: pref('tab', 'coda'), d: null, err: '', off: false, at: 0, hold: false };
  let MAIN = null, ROOT = null, poll = 0, IO = null;
  const owner = () => !!ME && ME.role === 'owner';

  // ------------------------------------------------------------------ utilità
  const num = (n) => (+n || 0).toLocaleString('it-IT');
  const short = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
  // video, foto e copertine: solo dallo storage del nostro progetto (link firmati del bucket gen o bucket pubblico trend)
  const okMedia = (u) => (typeof u === 'string' && u.startsWith(SB_URL + '/storage/v1/object/') && !/[\s<>"'\\]/.test(u) ? u : '');
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const pval = (v, k) => (typeof v === 'string' && /^\d+(\.\d+)?s$/.test(v) ? v.slice(0, -1) + ' s' : k === 'duration' && typeof v === 'number' ? v + ' s' : String(v));
  const day = (iso) => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const ico = (d, size) => {
    const s = svgEl('svg', { viewBox: '0 0 24 24', width: String(size || 16), height: String(size || 16), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    for (const p of [].concat(d)) s.append(svgEl('path', { d: p }));
    return s;
  };
  const LOCK = ['M7 11V8a5 5 0 0 1 10 0v3', 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z'];
  const DOWN = ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'];
  const NOTE = ['M9 18V5l11-2v13', 'M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', 'M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'];
  const busy = () => !!document.querySelector('.modal-bg');

  // ------------------------------------------------------------------ dati
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke(FN, { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context; let code = '', message = '';
      if (ctx && typeof ctx.json === 'function') {
        try { const j = await ctx.json(); code = (j && typeof j.error === 'string' && j.error) || ''; message = (j && typeof j.message === 'string' && j.message) || ''; } catch (e) { /* */ }
      }
      // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
      if (gateOf(code) && !again && await reauth(gateOf(code))) return call(op, body, true);
      if (gateOf(code)) code = code === 'mfa_recent' ? 'mfa_recent' : 'auth';
      const st = ctx && ctx.status;
      throw { code: code || (st === 404 ? 'fn_missing' : st === 401 ? 'auth' : st >= 500 ? 'server' : 'net'), message };
    }
    return res.data;
  }
  // frase per l'errore: prima quelle del pannello, poi il messaggio del server (già in italiano), poi una frase generica
  const why = (e) => { const c = (e && e.code) || ''; return ERR[c] || (e && e.message ? short(e.message, 200) : ERR.server); };
  async function fetchState(soft) {
    try {
      const d = await call('shared_state');
      if (!d || typeof d !== 'object' || (d.queue && !Array.isArray(d.queue))) throw { code: 'server' };
      d.queue = Array.isArray(d.queue) ? d.queue : [];
      d.online = Array.isArray(d.online) ? d.online : [];
      d.settings = d.settings && typeof d.settings === 'object' ? d.settings : {};
      d.counts = d.counts && typeof d.counts === 'object' ? d.counts : {};
      T.d = d; T.err = ''; T.off = false; T.at = Date.now();
    } catch (e) {
      if (OFF.includes(e.code)) { T.d = null; T.off = true; T.err = ''; return; }
      if (soft && T.d) return;   // aggiornamento da solo: restano i dati di prima
      T.d = null; T.off = false; T.err = why(e);
    }
  }
  const D = () => T.d || { queue: [], online: [], settings: {}, counts: {} };
  const queue = () => D().queue;
  const online = () => D().online;
  const sets = () => D().settings;
  const cnt = (k, fb) => (typeof D().counts[k] === 'number' ? D().counts[k] : fb);
  const modelOf = (x) => x.model_name || x.model || '';
  // il tipo si dice solo quando non è un video (foto, audio)
  const kindOf = (x) => (x.kind && x.kind !== 'video' ? KIND[x.kind] || '' : '');
  // un'azione con il suo pulsante: fermo mentre lavora, errore nella riga sotto (o in un avviso se la riga non c'è più)
  async function run(btn, msg, fn) {
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = '';
    try { await fn(); } catch (e) {
      if (e && OFF.includes(e.code)) { T.off = true; T.d = null; paint(); return; }
      if (msg && msg.isConnected) msg.textContent = why(e); else toast(why(e));
      // il lavoro non c'è più o è cambiato: i dati si rileggono
      if (e && ['missing', 'not_found', 'gone', 'state', 'not_public', 'private', 'blocked', 'takedown', 'files', 'has_files', 'inputs'].includes(e.code)) { await fetchState(true); paint(); }
    } finally { if (btn && btn.isConnected) btn.disabled = false; }
  }

  // ------------------------------------------------------------------ video che girano da soli, muti
  // Solo quelli che si vedono (IntersectionObserver), mai con la finestra aperta o la scheda nascosta; con «riduci movimento» partono al passaggio del mouse.
  const play = (v) => { if (T.hold || document.hidden) return; const p = v.play(); if (p && p.catch) p.catch(() => { /* il browser può rifiutare: resta ferma */ }); };
  function watch() {
    if (IO) { IO.disconnect(); IO = null; }
    if (!ROOT || reduced() || typeof IntersectionObserver !== 'function') return;
    IO = new IntersectionObserver((ents) => { for (const e of ents) { if (e.isIntersecting) play(e.target); else e.target.pause(); } }, { threshold: 0.35 });
    ROOT.querySelectorAll('video.cm-auto').forEach((v) => IO.observe(v));
  }
  function hold(on) {
    T.hold = on;
    if (!ROOT) return;
    if (on) ROOT.querySelectorAll('video.cm-auto').forEach((v) => v.pause()); else watch();
  }
  document.addEventListener('visibilitychange', () => {
    if (S.view !== VIEW || !ROOT) return;
    if (document.hidden) ROOT.querySelectorAll('video.cm-auto').forEach((v) => v.pause()); else watch();
  });
  // anteprima di un video, una foto o un audio: video muto in loop che parte da solo quando si vede
  function media(x, o = {}) {
    const kind = KIND[x.kind] ? x.kind : 'video';
    const src = okMedia(o.online ? x.video : x.video_url), poster = okMedia(o.online ? x.poster : x.poster_url);
    const box = el('div', { class: 'cm-m' + (o.big ? ' big' : '') });
    if (kind === 'image') {
      const u = src || poster;
      if (u) box.append(el('img', { src: u, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })); else box.classList.add('empty');
      return box;
    }
    if (kind === 'audio') {
      box.classList.add('aud');
      if (poster) box.append(el('img', { src: poster, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }));
      box.append(el('span', { class: 'cm-aud-i' }, ico(NOTE, o.big ? 34 : 26)));
      if (src && o.big) box.append(el('audio', { src, controls: true, preload: 'metadata' }));
      return box;
    }
    if (!src) { box.classList.add('empty'); if (poster) box.append(el('img', { src: poster, alt: '', referrerpolicy: 'no-referrer' })); return box; }
    if (o.big) {
      // nella finestra: con i comandi e l'audio (l'ha aperta un clic)
      const v = el('video', { src, poster: poster || null, controls: true, loop: true, playsinline: true, preload: 'auto' });
      setTimeout(() => { const p = v.play(); if (p && p.catch) p.catch(() => { /* */ }); }, 0);
      box.append(v);
      return box;
    }
    const v = el('video', { class: 'cm-auto', src, poster: poster || null, muted: true, loop: true, playsinline: true, preload: 'metadata', disablepictureinpicture: true, 'aria-hidden': 'true' });
    v.muted = true; v.defaultMuted = true;
    if (reduced()) {
      box.addEventListener('mouseenter', () => play(v));
      box.addEventListener('mouseleave', () => { v.pause(); try { v.currentTime = 0; } catch (e) { /* */ } });
    }
    box.append(v);
    return box;
  }
  // il segno di «Proteggi la copia»: il testo resta qui, in Studio non si mostra mai
  const protLine = (txt) => el('p', { class: 'cm-prot' }, ico(LOCK, 13), el('span', null, txt || 'Non si mostra in Studio'));

  // ------------------------------------------------------------------ azioni
  async function pick(j, btn, msg, after) {
    await run(btn, msg, async () => {
      await call('shared_pick', { job_id: j.job_id });
      dropTile('q', j.job_id, () => {
        T.d.queue = queue().filter((x) => x.job_id !== j.job_id);
        T.d.counts.queue = Math.max(0, cnt('queue', queue().length + 1) - 1);
        T.d.counts.online = cnt('online', online().length) + 1;
      });
      toast(sets().feed_on ? 'In Studio' : 'Pronto: si vede quando accendi «Mostra in Studio»');
      if (after) after();
      refreshSoon();
    });
  }
  async function discard(j, btn, msg, after) {
    if (!(await askOk('Non ricompare più qui.', { title: 'Scartare questo video?', ok: 'Scarta', danger: true }))) return;
    await run(btn, msg, async () => {
      await call('shared_discard', { job_id: j.job_id });
      dropTile('q', j.job_id, () => {
        T.d.queue = queue().filter((x) => x.job_id !== j.job_id);
        T.d.counts.queue = Math.max(0, cnt('queue', queue().length + 1) - 1);
      });
      toast('Scartato');
      if (after) after();
      refreshSoon();
    });
  }
  async function unpick(r, btn, msg, after) {
    if (!(await askOk('Esce subito da Studio e il file pubblico si cancella.', { title: 'Togliere da Studio?', ok: 'Togli', danger: true }))) return;
    await run(btn, msg, async () => {
      await call('shared_remove', { id: r.id });
      dropTile('o', r.id, () => {
        T.d.online = online().filter((x) => x.id !== r.id);
        T.d.counts.online = Math.max(0, cnt('online', online().length + 1) - 1);
      });
      toast('Tolto da Studio');
      if (after) after();
      refreshSoon();
    });
  }
  // Scarica: link firmato di 5 minuti dal server. Il file si legge qui (connect-src ha già SB_URL) e si salva col nome giusto, la pagina resta
  // dov'è; se la lettura non riesce, il link con ?download= (lo storage lo manda come allegato) si apre in una scheda nuova.
  async function download(ref, btn, msg) {
    await run(btn, msg, async () => {
      const r = await call('shared_download', ref);
      const u = okMedia(r && r.url);
      if (!u) throw { code: 'bad_url' };
      const ext = (/\.(mp4|webm|mov|m4v|png|jpe?g|webp|mp3|wav|m4a)$/i.exec(u.split('?')[0]) || [, 'mp4'])[1].toLowerCase();
      const name = 'noonframe-' + String(ref.job_id || ref.id || 'video').replace(/[^a-z0-9]/gi, '').slice(0, 8) + '.' + ext;
      const href = /[?&]download=/.test(u) ? u : u + (u.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(name);
      let blob = null;
      try { const res = await fetch(href, { credentials: 'omit', cache: 'no-store' }); if (res.ok) blob = await res.blob(); } catch (e) { blob = null; }
      const a = el('a', { rel: 'noopener noreferrer', hidden: true });
      if (blob) { a.href = URL.createObjectURL(blob); a.download = name; } else { a.href = href; a.target = '_blank'; }
      document.body.append(a); a.click(); a.remove();
      if (blob) setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast('Scaricato');
    });
  }
  // una scheda sparisce senza ridisegnare la griglia (gli altri video continuano a girare); con la griglia vuota si ridisegna il riquadro
  function dropTile(kind, id, change) {
    change();
    const t = ROOT && ROOT.querySelector('.cm-t[data-' + kind + '="' + CSS.escape(String(id)) + '"]');
    const empty = kind === 'q' ? !queue().length : !online().length;
    if (ROOT && ROOT._pane) ROOT._pane.sig = paneSig(ROOT._pane.tab);
    if (t && !empty) { t.classList.add('out'); setTimeout(() => { t.remove(); }, reduced() ? 0 : 180); paintTop(); }
    else paint(true);
  }
  // dopo un'azione i dati si rileggono (il server ha l'ultima parola), senza ridisegnare la griglia se non è cambiata
  let refT = 0;
  function refreshSoon() { clearTimeout(refT); refT = setTimeout(async () => { await fetchState(true); if (S.view === VIEW) paint(); }, 600); }

  // ------------------------------------------------------------------ pagina
  // firme: un riquadro si ridisegna solo se i suoi dati cambiano (i video non ripartono da capo a ogni aggiornamento);
  // i link firmati durano un'ora, quindi dopo 40 minuti la griglia si ridisegna comunque
  function paneSig(tab) {
    if (tab === 'coda') return 'q:' + queue().map((x) => x.job_id + (x.protect ? 'p' : '')).join(',');
    if (tab === 'online') return 'o:' + online().map((x) => x.id).join(',') + (sets().feed_on ? '+' : '-');
    return 'r:' + [!!sets().on, !!sets().default_public, !!sets().feed_on].join(',');
  }
  function paint(force) {
    if (S.view !== VIEW || !MAIN) return;
    if (T.off || (T.err && !T.d) || !T.d) {
      if (IO) { IO.disconnect(); IO = null; }
      ROOT = null;
      const body = el('div', { class: 'ov cm' });
      rc(MAIN, head(TITLE), el('div', { class: 'body' }, body));
      if (T.off) rc(body, el('section', { class: 'cm-off' }, el('h2', null, 'Non ancora online'), el('p', null, 'Arriva con la funzione «trend» nuova.')));
      else if (T.err) rc(body, el('div', { class: 'err' }, T.err));
      else rc(body, el('div', { class: 'loading' }, 'Caricamento…'));
      return;
    }
    if (!TABS.some(([k]) => k === T.tab)) T.tab = 'coda';
    // ossatura una volta sola: numeri (a destra del titolo), schede, riquadro
    if (!ROOT || !ROOT.isConnected || !MAIN.contains(ROOT)) {
      const nums = el('div', { class: 'cm-nums' });
      ROOT = el('div', { class: 'ov cm' }, el('div', { class: 'cm-top' }), el('div', { class: 'cm-pane' }));
      ROOT._pane = null; ROOT._nums = nums;
      rc(MAIN, head(TITLE, nums), el('div', { class: 'body' }, ROOT));
    }
    paintTop();
    const sig = paneSig(T.tab), P = ROOT._pane;
    if (force || !P || P.tab !== T.tab || P.sig !== sig || Date.now() - P.at > 40 * 60e3) {
      const pane = ROOT.querySelector('.cm-pane');
      rc(pane, { coda: queuePane, online: onlinePane, regole: rulesPane }[T.tab]());
      ROOT._pane = { tab: T.tab, sig, at: Date.now() };
      watch();
    }
    tick();
  }
  // numeri piccoli in cima e le schede
  function paintTop() {
    if (!ROOT) return;
    const q = cnt('queue', queue().length), o = cnt('online', online().length), t = cnt('today', null);
    const n = (v, label, tab) => el(tab ? 'button' : 'span', { class: 'cm-n', type: tab ? 'button' : null, onclick: tab ? () => go(tab) : null }, el('b', null, num(v)), el('span', null, label));
    const seg = el('div', { class: 'seg cm-tabs', role: 'group', 'aria-label': 'Scheda' },
      ...TABS.map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(T.tab === k), onclick: () => { if (T.tab !== k) go(k); } },
        l, k === 'coda' && q ? [' ', el('i', null, num(q))] : k === 'online' && o ? [' ', el('i', null, num(o))] : null)));
    rc(ROOT._nums, n(q, 'da controllare', 'coda'), n(o, 'in Studio', 'online'), t != null ? n(t, 'arrivati oggi') : null);
    rc(ROOT.querySelector('.cm-top'), seg);
  }
  function go(tab) { T.tab = tab; keep('tab', tab); paint(); }

  // Al posto della frase c'è solo un link: chi l'ha incollato voleva quasi sempre le clip di quel video. Il modello non lo apre e il video esce a caso
  const ONLY_LINK = /^\s*(?:https?:\/\/|www\.|youtu\.be\/)\S+\s*$/i;
  const textOf = (x) => (!x.prompt ? null : ONLY_LINK.test(x.prompt) ? el('p', { class: 'cm-p none' }, 'Al posto del testo ha incollato un link') : el('p', { class: 'cm-p' }, x.prompt));

  // ---- da controllare
  function queuePane() {
    const L = queue();
    if (!L.length) {
      return el('section', { class: 'cm-empty' }, el('b', null, 'Niente da controllare'),
        sets().on ? el('p', null, 'I video pubblici arrivano qui.')
          : el('p', null, 'La condivisione è spenta. ', el('button', { class: 'cm-a', type: 'button', onclick: () => go('regole') }, 'Regole')));
    }
    return el('div', { class: 'cm-grid' }, ...L.map(qTile));
  }
  function qTile(j) {
    const msg = el('p', { class: 'cm-err', role: 'alert' });
    const pk = el('button', { class: 'btn primary', type: 'button', onclick: () => pick(j, pk, msg) }, 'Metti in Studio');
    const ds = el('button', { class: 'btn ghost cm-dtxt', type: 'button', onclick: () => discard(j, ds, msg) }, 'Scarta');
    const dw = el('button', { class: 'btn ghost', type: 'button', onclick: () => download({ job_id: j.job_id }, dw, msg) }, ico(DOWN, 15), 'Scarica');
    return el('article', { class: 'cm-t', 'data-q': j.job_id },
      el('button', { class: 'cm-cv', type: 'button', 'aria-label': 'Apri il video', onclick: () => viewer(j, false) }, media(j)),
      el('div', { class: 'cm-tb' },
        el('p', { class: 'cm-meta' }, [kindOf(j), modelOf(j), when(j.created_at)].filter(Boolean).join(' · ')),
        textOf(j) || el('p', { class: 'cm-p none' }, 'Senza testo'),
        j.protect ? protLine() : null,
        msg,
        el('div', { class: 'cm-tf' }, pk, el('div', { class: 'cm-tf2' }, ds, dw))));
  }

  // ---- in Studio
  function onlinePane() {
    const L = online();
    const warn = L.length && !sets().feed_on ? el('p', { class: 'cm-warn' }, 'Studio non li mostra: «Mostra in Studio» è spento. ',
      el('button', { class: 'cm-a', type: 'button', onclick: () => go('regole') }, 'Regole')) : null;
    if (!L.length) return el('section', { class: 'cm-empty' }, el('b', null, 'Niente in Studio'), el('p', null, 'Quelli che metti in Studio arrivano qui.'));
    return el('div', { class: 'cm-on' }, warn, el('div', { class: 'cm-grid' }, ...L.map(oTile)));
  }
  function oTile(r) {
    const msg = el('p', { class: 'cm-err', role: 'alert' });
    const out = el('button', { class: 'btn', type: 'button', onclick: () => unpick(r, out, msg) }, 'Togli');
    const dw = el('button', { class: 'btn ghost', type: 'button', onclick: () => download({ id: r.id }, dw, msg) }, ico(DOWN, 15), 'Scarica');
    return el('article', { class: 'cm-t', 'data-o': r.id },
      el('button', { class: 'cm-cv', type: 'button', 'aria-label': 'Apri il video', onclick: () => viewer(r, true) }, media(r, { online: true })),
      el('div', { class: 'cm-tb' },
        el('p', { class: 'cm-meta' }, [kindOf(r), modelOf(r), 'in Studio ' + when(r.created_at)].filter(Boolean).join(' · ')),
        textOf(r),
        r.protect ? protLine(r.prompt ? null : 'Testo protetto') : null,
        msg,
        el('div', { class: 'cm-tf cm-tf-on' }, out, dw)));
  }

  // ---- regole: tre interruttori, una riga sotto ciascuno
  const RULES = [
    ['on', 'Condivisione attiva', 'Studio mostra «Pubblico» e «Proteggi la copia» a chi genera.', 'Studio mostra «Pubblico» e «Proteggi la copia» a chi genera.'],
    ['default_public', 'Pubblico acceso di base', 'Nei lavori nuovi parte acceso. Chi genera lo può spegnere.', 'Nei lavori nuovi «Pubblico» parte acceso. Chi genera lo può spegnere.'],
    ['feed_on', 'Mostra in Studio', 'I video che metti in Studio si vedono nella Home.', 'I video che hai messo in Studio si vedono subito nella Home, per tutti.'],
  ];
  function rulesPane() {
    const msg = el('p', { class: 'cm-err', role: 'alert' });
    const s = sets();
    const sw = ([k, label, sub, ask]) => {
      const b = el('button', { class: 'tgl cm-tgl', type: 'button', role: 'switch', 'aria-checked': String(!!s[k]), 'data-k': k,
        onclick: () => run(b, msg, async () => {
          const v = !sets()[k];
          if (v && !(await askOk(ask, { title: label + '?', ok: 'Accendi' }))) return;
          const next = { on: !!sets().on, default_public: !!sets().default_public, feed_on: !!sets().feed_on, [k]: v };
          b.setAttribute('aria-checked', String(v));
          try {
            const r = await call('shared_settings_save', next);
            T.d.settings = Object.assign({}, sets(), (r && r.settings && typeof r.settings === 'object') ? r.settings : next);
          } catch (e) { b.setAttribute('aria-checked', String(!v)); throw e; }
          toast(v ? 'Acceso' : 'Spento');
          if (ROOT && ROOT._pane) ROOT._pane.sig = paneSig('regole');
          paintTop();
        }) },
      el('span', null, label, el('small', null, sub)), el('i', { 'aria-hidden': 'true' }));
      return b;
    };
    return el('div', { class: 'cm-rules' },
      el('section', { class: 'cm-card' }, ...RULES.map(sw)),
      msg,
      el('p', { class: 'cm-note' }, 'Niente va in Studio da solo. I lavori con foto o video caricati non sono mai pubblici.'));
  }

  // ---- la finestra del video: grande, con l'audio, il testo intero e le stesse azioni
  function viewer(x, isOnline) {
    const prev = document.activeElement;
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); hold(false); try { if (prev && prev.isConnected) prev.focus(); } catch (e) { /* */ } };
    const esc = (e) => { const all = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && all[all.length - 1] === bg) { e.preventDefault(); close(); } };
    const box = el('div', { class: 'modal cm-win', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Video' });
    const bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, box);
    hold(true);
    document.addEventListener('keydown', esc);
    document.body.append(bg);
    const msg = el('p', { class: 'cm-err', role: 'alert' });
    const p = x.params && typeof x.params === 'object' ? x.params : {};
    const rows = [['Modello', modelOf(x)], ['Tipo', KIND[x.kind] || 'Video'],
      ...Object.keys(PARAM).filter((k) => p[k] != null && p[k] !== '').map((k) => [PARAM[k], pval(p[k], k)]),
      [isOnline ? 'In Studio dal' : 'Creato', day(x.created_at)], !isOnline && x.who ? ['Autore', x.who] : null].filter((r) => r && r[1]);
    let acts;
    if (isOnline) {
      const out = el('button', { class: 'btn', type: 'button', onclick: () => unpick(x, out, msg, close) }, 'Togli');
      const dw = el('button', { class: 'btn ghost', type: 'button', onclick: () => download({ id: x.id }, dw, msg) }, ico(DOWN, 15), 'Scarica');
      acts = [dw, el('span', { class: 'grow' }), out];
    } else {
      const ds = el('button', { class: 'btn ghost cm-dtxt', type: 'button', onclick: () => discard(x, ds, msg, close) }, 'Scarta');
      const dw = el('button', { class: 'btn ghost', type: 'button', onclick: () => download({ job_id: x.job_id }, dw, msg) }, ico(DOWN, 15), 'Scarica');
      const pk = el('button', { class: 'btn primary', type: 'button', onclick: () => pick(x, pk, msg, close) }, 'Metti in Studio');
      acts = [ds, dw, el('span', { class: 'grow' }), pk];
    }
    rc(box,
      el('div', { class: 'row cm-win-h' }, el('h2', { class: 'grow' }, modelOf(x) || 'Video'), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', onclick: close })),
      el('div', { class: 'cm-wb' },
        media(x, { big: true, online: isOnline }),
        el('div', { class: 'cm-wr' },
          x.prompt && ONLY_LINK.test(x.prompt) ? textOf(x) : null,
          x.prompt ? el('p', { class: 'cm-wp' }, x.prompt) : null,
          x.protect ? protLine(x.prompt ? null : 'Testo protetto') : null,
          el('dl', { class: 'cm-dl' }, ...rows.flatMap(([k, v]) => [el('dt', null, k), el('dd', { title: k === 'Autore' ? 'Stessa impronta, stessa persona' : null }, v)])))),
      el('div', { class: 'row cm-win-f' }, msg, ...acts));
    const first = box.querySelector('.cm-win-f .btn.primary') || box.querySelector('.cm-win-f .btn');
    if (first) first.focus();
  }

  // ------------------------------------------------------------------ aggiornamento da solo
  // ogni 90 secondi, con la sezione aperta e visibile e nessuna finestra aperta; la griglia si ridisegna solo se è cambiata
  function tick() {
    clearTimeout(poll);
    if (!T.d || S.view !== VIEW) return;
    poll = setTimeout(async () => {
      if (S.view !== VIEW) return;
      if (document.hidden || busy()) { tick(); return; }
      await fetchState(true);
      if (S.view === VIEW && !busy()) paint(); else tick();
    }, 90000);
  }

  EXT.push({
    match: (v) => v === VIEW,
    allowed: () => owner(),
    load: async (v, force) => { if (force || !T.d) await fetchState(); },
    render: (main) => { MAIN = main; paint(); },
    onGo: (v) => { if (v !== VIEW) { clearTimeout(poll); if (IO) { IO.disconnect(); IO = null; } ROOT = null; } },
  });
})();
