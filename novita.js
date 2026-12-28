// Studio › Pannelli (28 dic 2026): le schede «Novità» in cima alla Home di Studio, da scrivere, spostare e mettere online da qui.
// La prima è la grande; se ne vedono al massimo quattro. La scheda dei crediti (kind 'piano') la scrive Studio secondo il piano di chi guarda:
// da qui si sposta o si toglie. Dati: god_panels (v 2) e god_panel_save (save, order, remove). Traduzione e caricamento: funzione `trend`,
// op news_translate e news_upload (solo il proprietario). L'anteprima segue docs/studio/js/pages.js (newsList, newsHtml) e il suo css.
// Testi sempre con el() (nodi di testo).
(function () {
  'use strict';
  const FN = 'trend', SITE = 'https://noonframe.com', MEDIA = SITE + '/studio/media/', MAX = 4;
  const LANGS = [['en', 'Inglese'], ['fr', 'Francese'], ['de', 'Tedesco'], ['pt', 'Portoghese'], ['es', 'Spagnolo']];
  const F = [['chip', 'Etichetta', 30, 'Nuovo modello'], ['title', 'Titolo', 60, 'Kling 4.5 è arrivato'], ['sub', 'Riga sotto', 110, 'Facoltativa'], ['cta', 'Pulsante', 22, 'Provalo']];
  const FKEYS = F.map((f) => f[0]);
  // le pagine di Studio dove può portare una scheda (ROUTES di docs/studio/js/kit.js)
  const PAGES = [['#crea', 'Video'], ['#foto', 'Immagini'], ['#voce', 'Voce'], ['#musica', 'Musica'], ['#sfx', 'Effetti sonori'], ['#clip', 'Clipping'], ['#muovi', 'Copia movimento'], ['#sostituisci', 'Sostituisci persona'], ['#modifica', 'Modifica video'],
    ['#trend', 'Trend'], ['#mcp', 'MCP'], ['#creator', 'Creator'], ['#piani', 'Piani e crediti']];
  // video nostri già su Studio (docs/studio/media, con la copertina accanto)
  const LIB = ['ex-mente', 'hw-drago', 'hw-ronin', 'hw-eroe', 'hw-samurai', 'hw-auto', 'hw-tram2', 'vt-anime', 'vt-eroe', 'vt-neon', 'vt-isola', 'gk-notte', 'gk-giorno', 'ex-aura', 'ex-drago', 'ex-fulmine', 'ex-lama', 'ex-tram', 'ex-volo',
    'ed-hover', 'ed-moto', 'mv-ballo', 'mv-break', 'mv-robot-balla', 'mv-cavaliere-balla', 'sw-androide', 'sw-diner', 'sw-vicolo', 'mu-musica', 'mu-voce', 'clipping', 'mcp', 'n-discord', 'creator/copertina'];
  const BASE = { discord: 'n-discord', creators: 'creator/copertina', contest: 'contest', annuncio: 'ex-mente' };   // PMEDIA di pages.js
  const WALL = ['vt-anime', 'hw-ronin', 'gk-notte', 'ex-drago', 'ex-tram', 'sw-androide'];
  const ERR = {
    auth: 'Accesso scaduto: rientra nel pannello.', no_perm: 'Solo il proprietario può farlo.', file_type: 'Serve un video MP4 oppure una foto JPG, PNG o WebP.', file_big: 'Troppo pesante: massimo 30 MB per un video, 8 MB per una foto.',
    translate: 'La traduzione non è riuscita.', too_long: 'Un testo è troppo lungo.', upload: 'Il caricamento non è riuscito. Riprova.', op: 'Questa parte non è ancora online sul server.', fn_missing: 'Questa parte non è ancora online sul server.',
    ai_key: 'La traduzione non è riuscita.', net: 'Non riesco a raggiungere il server. Riprova.', server: 'Qualcosa non è andato. Riprova tra poco.',
  };
  const why = (e) => ERR[e && e.code] || ERR.server;
  let H = null, view = 'tel', ordT = 0, busyOrd = false;

  // ------------------------------------------------------------------ dati
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke(FN, { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context, st = ctx && ctx.status; let code = '';
      if (ctx && typeof ctx.json === 'function') { try { const j = await ctx.json(); code = (j && typeof j.error === 'string' && j.error) || ''; } catch (e) { /* */ } }
      if (gateOf(code) && !again && await reauth(gateOf(code))) return call(op, body, true);
      throw { code: gateOf(code) ? 'auth' : code || (st === 404 ? 'fn_missing' : st === 401 ? 'auth' : st >= 500 ? 'server' : 'net') };
    }
    return res.data;
  }
  const list = () => (H.P.panels || []).slice().sort((a, b) => ((a.position || 0) - (b.position || 0)) || String(a.id).localeCompare(String(b.id)));
  const T = (p) => (p.i18n && p.i18n.it) || {};
  const over = (p) => !!p.ends_at && Date.parse(p.ends_at) <= Date.now();
  const soon = (p) => !!p.starts_at && Date.parse(p.starts_at) > Date.now();
  const locked = (p) => p.kind === 'contest' && !H.P.contest_public;
  const team = (p) => p.test_only || locked(p);
  const name = (p) => (p.kind === 'piano' ? 'Crediti e piani' : T(p).title || p.id);
  const day = (iso) => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const say = (p) => (p.kind === 'piano' ? 'Cambia da sola secondo il piano di chi guarda'
    : [team(p) ? 'Solo team' : 'Per tutti', soon(p) ? 'dal ' + day(p.starts_at) : null, over(p) ? 'finita il ' + day(p.ends_at) : p.ends_at ? 'fino al ' + day(p.ends_at) : null].filter(Boolean).join(' · '));
  async function send(arg, msg) {
    try { await sql('god_panel_save', arg); if (msg) toast(msg); } catch (e) { toast(explain(e)); await H.reload(); return false; }
    await H.reload(); return true;
  }

  // ------------------------------------------------------------------ anteprima
  const okUp = (u) => typeof u === 'string' && u.startsWith(SB_URL + '/storage/v1/object/public/trend/') && !/[\s<>"'\\]/.test(u);
  function pic(p, still) {
    const m = p.media, up = okUp(m) || /^blob:/.test(m || ''), src = up ? m : MEDIA + (m || BASE[p.kind] || 'ex-mente'), mp4 = !up || p.mp4 || /\.mp4$/.test(m), cover = up ? p.poster || '' : src + '.jpg';
    if (!mp4) return el('img', { src, alt: '', loading: 'lazy' });
    if (still) return cover ? el('img', { src: cover, alt: '', loading: 'lazy' }) : el('span', null);
    const v = el('video', { src: up ? src : src + '.mp4', poster: cover || null, muted: true, loop: true, playsinline: true, preload: 'metadata', tabindex: '-1', 'aria-hidden': 'true' });
    v.muted = true;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) v.play().catch(() => {});
    return v;
  }
  function card(p, big, wide) {
    const c = 'nvp' + (wide ? ' w' : '') + (big ? ' big' : '');
    if (p.kind === 'piano') return el('div', { class: c + ' pl' }, el('span', { class: 'nvp-m wall' }, ...WALL.map((m) => el('img', { src: MEDIA + m + '.jpg', alt: '', loading: 'lazy' }))),
      el('span', { class: 'nvp-t' }, el('small', null, 'Piano Pro'), el('b', { class: 'n' }, '3.200'), el('span', { class: 'nvp-s on' }, 'crediti al mese'), el('span', { class: 'nvp-b' }, 'Passa a Pro')));
    const t = T(p);
    return el('div', { class: c + (p.kind === 'creators' && !p.media ? ' ugc' : '') }, el('span', { class: 'nvp-m' }, pic(p)), team(p) ? el('span', { class: 'nvp-team' }, 'Solo team') : null,
      el('span', { class: 'nvp-t' }, t.chip ? el('small', null, t.chip) : null, el('b', null, t.title || 'Titolo'), t.sub ? el('span', { class: 'nvp-s' }, t.sub) : null, t.cta ? el('span', { class: 'nvp-b' }, t.cta) : null));
  }
  function preview(ps) {
    let l = ps.slice(0, MAX);
    const at = l.findIndex((p) => p.kind === 'piano');
    if (view === 'pc' && at > 1) { l = l.slice(); l.splice(1, 0, l.splice(at, 1)[0]); }   // come Studio: sul computer i crediti vanno nel posto alto
    return el('div', { class: 'nvp-box ' + view, 'data-n': String(l.length) }, view === 'tel' ? el('div', { class: 'nvp-h' }, 'Novità') : null,
      el('div', { class: 'nvp-g' }, ...l.map((p, i) => card(p, i === 0, i === 0 || (l.length % 2 === 0 && i === l.length - 1)))));
  }

  // ------------------------------------------------------------------ pagina
  const svgI = (d, w) => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', 'stroke-width': w || '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };
  const UP = 'M6 15l6-6 6 6', DOWN = 'M6 9l6 6 6-6', PLUS = 'M12 5v14M5 12h14';
  function pane(P, o) {
    H = { P, reload: o.reload, paint: o.paint };
    const all = list(), on = all.filter((p) => p.enabled && !over(p)), off = all.filter((p) => !p.enabled || over(p));
    const seen = on.filter((p) => !soon(p));
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Anteprima' }, ...[['tel', 'Telefono'], ['pc', 'Computer']].map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': String(view === k), onclick: () => { view = k; H.paint(); } }, l)));
    return el('div', { class: 'nv' },
      el('div', { class: 'nv-top' }, el('div', null, el('h2', null, 'Novità'), el('p', null, 'In cima alla Home di Studio. La prima è la grande, se ne vedono quattro.')),
        el('button', { class: 'btn primary', type: 'button', onclick: () => edit(null) }, svgI(PLUS), 'Nuova comunicazione')),
      el('div', { class: 'nv-cols' },
        el('div', { class: 'nv-l' },
          el('h3', null, 'Nella Home'),
          on.length ? el('ol', { class: 'nv-rows' }, ...on.map((p, i) => row(p, on, i, seen.indexOf(p)))) : el('p', { class: 'nv-no' }, 'Nessuna scheda: la sezione Novità non si vede.'),
          off.length ? el('h3', null, 'Fuori dalla Home') : null,
          off.length ? el('ul', { class: 'nv-rows' }, ...off.map((p) => row(p, null, 0, -1))) : null),
        el('div', { class: 'nv-r' }, seg, seen.length ? preview(seen) : el('p', { class: 'nv-no' }, 'Niente da vedere.'))));
  }
  function row(p, on, i, at) {
    const btn = (l, f, cls) => el('button', { class: 'btn sm ' + (cls || ''), type: 'button', onclick: f }, l);
    return el('li', { class: 'nv-row' + (on ? '' : ' off'), 'data-id': p.id },
      on ? el('span', { class: 'nv-mv' },
        el('button', { type: 'button', 'data-k': 'up-' + p.id, 'aria-label': 'Sposta su: ' + name(p), disabled: i === 0 ? true : null, onclick: () => move(on, i, -1) }, svgI(UP)),
        el('button', { type: 'button', 'data-k': 'dw-' + p.id, 'aria-label': 'Sposta giù: ' + name(p), disabled: i === on.length - 1 ? true : null, onclick: () => move(on, i, 1) }, svgI(DOWN))) : null,
      el('span', { class: 'nv-i' }, p.kind === 'piano' ? el('img', { src: MEDIA + 'pl-pro.jpg', alt: '', loading: 'lazy' }) : pic(p, true)),
      el('span', { class: 'nv-t' }, el('b', null, name(p)), el('small', null, (at === 0 ? 'Grande · ' : at >= MAX ? 'Non ci sta: se ne vedono quattro · ' : '') + say(p))),
      el('span', { class: 'nv-a' },
        p.kind === 'piano' ? null : btn('Modifica', () => edit(p)),
        on ? btn('Togli', () => send({ id: p.id, enabled: false }, 'Tolta dalla Home')) : null,
        !on && p.kind !== 'piano' ? btn('Elimina', () => drop(p), 'ghost') : null,
        !on ? btn('Metti online', () => goLive(p), 'primary') : null));
  }
  // si sposta subito sullo schermo; il server riceve l'ordine finito, una volta sola
  function move(on, i, d) {
    if (busyOrd) return;
    const ids = on.map((p) => p.id), [x] = ids.splice(i, 1); ids.splice(i + d, 0, x);
    const rest = list().map((p) => p.id).filter((id) => !ids.includes(id)), full = [...ids, ...rest];
    H.P.panels.forEach((p) => { p.position = (full.indexOf(p.id) + 1) * 10; });
    H.paint();
    const b = document.querySelector('.nv [data-k="' + (d < 0 ? 'up-' : 'dw-') + x + '"]'); if (b && !b.disabled) b.focus({ preventScroll: true });
    clearTimeout(ordT);
    ordT = setTimeout(async () => { busyOrd = true; try { await send({ op: 'order', ids: full }, 'Ordine salvato'); } finally { busyOrd = false; } }, 800);
  }
  async function goLive(p) {
    const again = over(p);
    if (again) { edit(p); toast('La data di fine è passata: cambiala o toglila'); return; }
    const who = p.kind === 'piano' ? '' : team(p) ? 'La vedrà solo il team.' : soon(p) ? 'La vedranno tutti dal ' + day(p.starts_at) + '.' : 'La vedranno subito tutti nella Home di Studio.';
    if (who && !(await askOk(who, { title: 'Mettere online «' + name(p) + '»?', ok: 'Metti online' }))) return;
    send({ id: p.id, enabled: true }, 'Online');
  }
  async function drop(p) {
    if (await askOk('Sparisce per sempre, testi compresi.', { title: 'Eliminare «' + name(p) + '»?', ok: 'Elimina', danger: true })) send({ id: p.id, op: 'remove' }, 'Eliminata');
  }

  // ------------------------------------------------------------------ scheda da scrivere
  const local = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  // il primo fotogramma del video, per la copertina. Se il browser non lo legge non lo leggerebbe nemmeno chi guarda
  const frame = (url) => new Promise((ok, no) => {
    const v = document.createElement('video'), t = setTimeout(() => no({ code: 'video' }), 15000), end = (f, x) => { clearTimeout(t); f(x); };
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onerror = () => end(no, { code: 'video' });
    v.onloadeddata = () => { v.currentTime = Math.min(0.2, (v.duration || 1) / 2); };
    v.onseeked = () => {
      const w = Math.min(1280, v.videoWidth), c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * v.videoHeight / v.videoWidth);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? end(ok, b) : end(no, { code: 'video' })), 'image/jpeg', 0.84);
    };
    v.src = url;
  });
  function edit(p) {
    const nw = !p, src = p || { id: 'nov-' + Date.now().toString(36), kind: 'annuncio', enabled: true, test_only: false, link: '#crea', media: null, poster: null, i18n: {} };
    const s = { kind: src.kind, media: src.media || null, poster: src.poster || null, i18n: JSON.parse(JSON.stringify(src.i18n || {})), test_only: !!src.test_only };
    s.i18n.it = s.i18n.it || {};
    const was = JSON.stringify(FKEYS.map((k) => T(src)[k] || '')), hand = new Set();
    let file = null, cover = null, blob = '', working = false;
    const prev = document.activeElement;
    const close = () => { if (working) return; if (blob) URL.revokeObjectURL(blob); bg.remove(); document.removeEventListener('keydown', key); try { if (prev && prev.isConnected) prev.focus(); } catch (e) { /* */ } };
    const key = (e) => { const a = document.querySelectorAll('.modal-bg'); if (e.key === 'Escape' && a[a.length - 1] === bg) { e.preventDefault(); close(); } };
    const see = el('div', { class: 'nve-see' }), msg = el('p', { class: 'nve-err', role: 'alert' });
    const now = () => ({ kind: s.kind, media: s.media, poster: s.poster, mp4: file && file.type === 'video/mp4', i18n: s.i18n, test_only: s.test_only });
    let seeT = 0;
    const show = (soft) => { clearTimeout(seeT); seeT = setTimeout(() => { rc(see, el('div', { class: 'nvp-box tel' }, el('div', { class: 'nvp-g' }, card(now(), true, true), card(now(), false, false), el('div', { class: 'nvp void' })))); }, soft ? 250 : 0); };
    const field = ([k, l, max, ph]) => {
      const left = el('small', { class: 'num' }, ''), cnt = () => { const n = max - i.value.length; left.textContent = n <= 12 ? String(n) : ''; };
      const i = el('input', { class: 'search', type: 'text', maxlength: String(max), placeholder: ph, value: s.i18n.it[k] || '', oninput: () => { s.i18n.it[k] = i.value; cnt(); msg.textContent = ''; show(true); } });
      return el('label', { class: 'nve-f' + (k === 'title' || k === 'sub' ? ' wide' : '') }, el('span', null, l, left), i);
    };
    // dove porta
    const cur = src.link || (s.kind === 'creators' ? '#creator' : ''), known = PAGES.some(([v]) => v === cur);
    const url = el('input', { class: 'search', type: 'url', placeholder: 'https://', oninput: () => { msg.textContent = ''; }, value: cur && !known ? cur : '', 'aria-label': 'Indirizzo' });
    const to = el('select', { class: 'search', onchange: () => { msg.textContent = ''; url.hidden = to.value !== 'url'; if (!url.hidden) url.focus(); } }, el('option', { value: '' }, 'Nessun link'),
      el('optgroup', { label: 'Pagine di Studio' }, ...PAGES.map(([v, l]) => el('option', { value: v }, l))), el('option', { value: 'url' }, 'Un altro indirizzo'));
    to.value = !cur ? '' : known ? cur : 'url'; url.hidden = to.value !== 'url';
    // video o foto
    const pick = el('div', { class: 'nve-pics', role: 'group', 'aria-label': 'Video o foto' });
    const choose = (m, ps) => { file = null; cover = null; s.media = m; s.poster = ps || null; tiles(); show(); };
    const inp = el('input', { type: 'file', accept: 'video/mp4,image/jpeg,image/png,image/webp', hidden: true, onchange: () => { const f = inp.files[0]; inp.value = ''; if (f) take(f); } });
    async function take(f) {
      msg.textContent = '';
      const vid = f.type === 'video/mp4';
      if (!vid && !/^image\/(jpeg|png|webp)$/.test(f.type)) { msg.textContent = ERR.file_type; return; }
      if (f.size > (vid ? 30 : 8) * 1048576) { msg.textContent = ERR.file_big; return; }
      const u = URL.createObjectURL(f); let c = null;
      if (vid) { try { c = await frame(u); } catch (e) { URL.revokeObjectURL(u); msg.textContent = 'Il browser non legge questo video. Esportalo in MP4 (H.264) e riprova.'; return; } }
      if (blob) URL.revokeObjectURL(blob);
      blob = u; file = f; cover = c; s.media = u; s.poster = null; tiles(); show();
    }
    const own = okUp(src.media) ? src : null;
    function tiles() {
      const tile = (on, kid, lab, f) => el('button', { type: 'button', class: 'nve-pic', 'aria-pressed': String(on), 'aria-label': lab, onclick: f }, kid);
      const base = BASE[s.kind], y = pick.scrollLeft;
      rc(pick, el('button', { type: 'button', class: 'nve-pic up', onclick: () => inp.click() }, svgI(PLUS), 'Carica'),
        file ? tile(true, file.type === 'video/mp4' ? pic({ media: s.media, mp4: true }) : el('img', { src: s.media, alt: '' }), 'Il tuo file', () => {}) : null,
        own ? tile(!file && s.media === own.media, pic(own, true), 'Il file di prima', () => choose(own.media, own.poster)) : null,
        ...[base, ...LIB.filter((m) => m !== base)].map((m) => { const v = m === base ? null : m; return tile(!file && (s.media || null) === v, el('img', { src: MEDIA + m + '.jpg', alt: '', loading: 'lazy' }), m, () => choose(v)); }));
      pick.scrollLeft = y;
    }
    // quando e chi
    const from = el('input', { class: 'search', type: 'datetime-local', value: local(src.starts_at) }), till = el('input', { class: 'search', type: 'datetime-local', value: local(src.ends_at) });
    const who = el('div', { class: 'seg', role: 'group', 'aria-label': 'Chi la vede' });
    const lock = s.kind === 'contest' && !H.P.contest_public; if (lock) s.test_only = true;
    const drawWho = () => rc(who, ...[[false, 'Tutti'], [true, 'Solo team']].map(([v, l]) => el('button', { type: 'button', 'aria-pressed': String(s.test_only === v), disabled: lock && !v ? true : null, onclick: () => { s.test_only = v; drawWho(); show(); } }, l)));
    // le altre lingue: le scrive Claude quando salvi; si possono correggere a mano
    const langs = el('div', { class: 'nve-langs' });
    const drawLangs = () => rc(langs, ...LANGS.map(([l, n]) => el('div', { class: 'nve-lang' }, el('b', null, n), ...F.filter(([k]) => (s.i18n.it[k] || '').trim() || (s.i18n[l] || {})[k]).map(([k, lab, max]) => {
      const i = el('input', { class: 'search', type: 'text', maxlength: String(k === 'title' ? 90 : k === 'sub' ? 140 : k === 'cta' ? 24 : 30), 'aria-label': n + ', ' + lab, value: (s.i18n[l] || {})[k] || '', placeholder: lab, oninput: () => { s.i18n[l] = Object.assign({}, s.i18n[l], { [k]: i.value }); hand.add(l); } }); return i;
    }))));
    async function translate() {
      const t = {}; FKEYS.forEach((k) => { const v = (s.i18n.it[k] || '').trim(); if (v) t[k] = v; });
      const r = await call('news_translate', { text: t });
      LANGS.forEach(([l]) => { if (!hand.has(l)) s.i18n[l] = r.i18n[l]; });
    }
    const save = el('button', { class: 'btn primary', type: 'button', onclick: go }, nw ? 'Metti online' : 'Salva');
    const step = (t) => { save.textContent = t; };
    async function go() {
      msg.textContent = '';
      const it = s.i18n.it; FKEYS.forEach((k) => { it[k] = (it[k] || '').trim(); });
      if (!it.title) { msg.textContent = 'Scrivi il titolo.'; form.querySelector('.nve-f.wide input').focus(); return; }
      const link = to.value === 'url' ? url.value.trim() : to.value;
      if (to.value === 'url' && !/^(https:\/\/[^\s<>"']{3,250}|mailto:[^\s<>"']{3,200})$/.test(link)) { msg.textContent = 'L’indirizzo deve iniziare con https://'; url.focus(); return; }
      const a = from.value ? new Date(from.value).toISOString() : '', b = till.value ? new Date(till.value).toISOString() : '';
      if (a && b && b <= a) { msg.textContent = 'La fine deve venire dopo l’inizio.'; return; }
      if (b && Date.parse(b) <= Date.now() && b !== src.ends_at) { msg.textContent = 'La data di fine è già passata.'; return; }
      working = true; save.disabled = true;
      try {
        if (file) {
          step('Carico…');
          const r = await call('news_upload', { type: file.type, size: file.size }), up = (x, f, type) => sb.storage.from('trend').uploadToSignedUrl(x.path, x.token, f, { contentType: type, cacheControl: '31536000' });
          const done = await Promise.all([up(r.file, file, file.type), r.poster && cover ? up(r.poster, cover, 'image/jpeg') : null]);
          if (done.some((x) => x && x.error)) throw { code: 'upload' };
          s.media = r.file.url; s.poster = r.poster ? r.poster.url : null; file = null;
        }
        const changed = JSON.stringify(FKEYS.map((k) => it[k] || '')) !== was, miss = LANGS.some(([l]) => !hand.has(l) && !(s.i18n[l] || {}).title);
        if (changed || miss) {
          step('Traduco…');
          try { await translate(); } catch (e) {
            working = false;
            if (!(await askOk(why(e) + ' Finché non riesce, nelle altre lingue si legge l’italiano.', { title: 'Salvare solo in italiano?', ok: 'Salva lo stesso' }))) return;
            working = true; LANGS.forEach(([l]) => { if (!hand.has(l)) delete s.i18n[l]; });
          }
        }
        step('Salvo…');
        const arg = { id: src.id, kind: s.kind, test_only: s.test_only, link, media: s.media, poster: s.poster, i18n: s.i18n, starts_at: a, ends_at: b };
        if (nw) { arg.enabled = true; arg.position = 0; }
        await sql('god_panel_save', arg);
        if (nw) await sql('god_panel_save', { op: 'order', ids: [src.id, ...list().filter((x) => x.enabled).map((x) => x.id)] });
        working = false; close(); toast(nw ? (a && Date.parse(a) > Date.now() ? 'Programmata' : 'Online, al primo posto') : 'Salvata'); await H.reload();
      } catch (e) { msg.textContent = e && ERR[e.code] ? why(e) : explain(e); } finally { working = false; save.disabled = false; step(nw ? 'Metti online' : 'Salva'); }
    }
    const form = el('div', { class: 'nve-l' },
      el('div', { class: 'nve-grid' }, field(F[0]), field(F[3]), field(F[1]), field(F[2])),
      el('div', { class: 'nve-s' }, el('h3', null, 'Video o foto'), pick, inp),
      el('div', { class: 'nve-grid' }, el('label', { class: 'nve-f' }, el('span', null, 'Dove porta'), to), url, el('div', { class: 'nve-f' }, el('span', null, 'Chi la vede'), who),
        el('label', { class: 'nve-f' }, el('span', null, 'Da quando', el('small', null, 'vuoto = subito')), from), el('label', { class: 'nve-f' }, el('span', null, 'Fino a quando', el('small', null, 'vuoto = sempre')), till)),
      el('details', { class: 'nve-more', ontoggle: (e) => { if (e.currentTarget.open) drawLangs(); } }, el('summary', null, 'Altre lingue', el('small', null, 'si traducono da sole')), langs));
    const box = el('div', { class: 'modal nve', role: 'dialog', 'aria-modal': 'true', 'aria-label': nw ? 'Nuova comunicazione' : 'Modifica' },
      el('div', { class: 'nve-h' }, el('h2', null, nw ? 'Nuova comunicazione' : 'Modifica'), el('button', { class: 'btn sm', type: 'button', 'aria-label': 'Chiudi', title: 'Chiudi', onclick: close }, 'Chiudi')),
      el('div', { class: 'nve-b' }, form, el('div', { class: 'nve-r' }, see, el('small', null, 'In grande e a metà, da telefono'))),
      el('div', { class: 'row nve-end' }, msg, el('button', { class: 'btn', type: 'button', onclick: close }, 'Annulla'), save));
    const bg = el('div', { class: 'modal-bg' }, box);
    tiles(); drawWho(); show();
    document.addEventListener('keydown', key); document.body.append(bg);
    setTimeout(() => { const i = form.querySelector('.nve-f.wide input'); if (i && matchMedia('(hover: hover)').matches) i.focus(); }, 30);
  }
  window.NF_NOVITA = { pane };
})();
