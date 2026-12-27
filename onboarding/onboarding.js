// NoonFrame Studio · onboarding a domande (proposta 39, approvata da Emanuele il 20 dic 2026), con domande e fine che arrivano
// dal database (pannello admin › Onboarding). Contratto: tools/onboarding/CONTRATTO.md del ramo feature/onboarding di VODcut.
//
// Modulo AUTONOMO: nessun import da altri moduli di Studio, nessun dato salvato sul dispositivo. Il pannello admin ne usa una copia
// identica byte per byte nella sua anteprima (onboarding/anteprima.html di admin-dashboard), su un altro dominio: se cambi questo file
// (o ../css/onboarding.css), va ricopiato anche lì.
//
//   txt(nodo, campo, lingua)   testo di un campo della configurazione nella lingua giusta (la regola «Lingue» del contratto sta solo qui)
//   mountOnboarding(opts)      onboarding a schermo intero sopra la pagina; restituisce { update(data, goto), destroy() }
//     opts.data       risposta di web_onboarding op get: { fase, domande, fine, nome, lang, variant, resume }
//     opts.lang       lingua (it, en, fr, de, pt, es); con update() vale data.lang se c'è
//     opts.device     pc | tablet | tel (solo informativo: l'impaginazione segue la larghezza della finestra)
//     opts.mediaBase  cartella dei video e delle foto (in Studio /studio/media/)
//     opts.preview    true nell'anteprima del pannello: niente onStep/onDone, update() ridisegna e va alla domanda goto
//     opts.ref        codice del creator (facoltativo; senza, si legge ?ref= dall'indirizzo)
//     opts.onStep({ kind: 'shown'|'answer'|'skip'|'back', q, v, altro, ms, order, link, pos })   come op step del contratto
//     opts.onDone({ ms })   fine dell'ultima domanda, prima della chiusura animata (op done)
//     opts.onClose()        dopo la chiusura animata, quando si vede la pagina sotto (chi ha montato chiama destroy())
// I testi della configurazione li scrive il team: passano sempre dall'escape; {nome} si mette dopo l'escape del nome.

const LANGS = ['it', 'en', 'fr', 'de', 'pt', 'es'];
// testi dell'interfaccia (quelli delle domande arrivano dal database)
const UI = {
  it: { go: 'Continua', start: 'Inizia', skip: 'Salta', back: 'Indietro', hello: 'Ciao {nome}', progress: 'Avanzamento', type: 'Scrivi qui' },
  en: { go: 'Continue', start: 'Start', skip: 'Skip', back: 'Back', hello: 'Hi {nome}', progress: 'Progress', type: 'Type here' },
  fr: { go: 'Continuer', start: 'Commencer', skip: 'Passer', back: 'Retour', hello: 'Bonjour {nome}', progress: 'Progression', type: 'Écris ici' },
  de: { go: 'Weiter', start: 'Los geht’s', skip: 'Überspringen', back: 'Zurück', hello: 'Hallo {nome}', progress: 'Fortschritt', type: 'Hier eingeben' },
  pt: { go: 'Continuar', start: 'Começar', skip: 'Pular', back: 'Voltar', hello: 'Olá, {nome}', progress: 'Progresso', type: 'Escreva aqui' },
  es: { go: 'Continuar', start: 'Empezar', skip: 'Omitir', back: 'Atrás', hello: 'Hola, {nome}', progress: 'Progreso', type: 'Escribe aquí' },
};
// risposte d'esempio per «Guarda la fine» e per le domande a metà nell'anteprima (come SAMPLE della 39); per le domande che non
// sono qui si prende la prima scelta normale (due per le domande a più scelte)
const SAMPLE = { canale: ['tiktok'], ruolo: ['creator'], follower: ['1k-10k'], ore: ['5-10'], tool: ['higgsfield', 'kling'],
  dolore: ['abbonamenti'], crea: ['video', 'clip'], convinto: ['modelli'], posto: ['higgsfield'], quasi: ['prezzo'], usi: ['video'] };
const MEDIA = /^[a-z0-9][a-z0-9_-]{0,40}$/;
const REF = /^[a-z0-9_]{1,24}$/;
const AUTO_MS = 220;      // una scelta sola: si va avanti da soli dopo questo tempo
const FADE_MS = 150;      // dissolvenza fra le domande
const LOGO = '<svg class="nfob-logo" viewBox="12 12 76 76" width="22" height="22" aria-hidden="true"><rect x="14.25" y="14.25" width="39.5" height="27.5" fill="#fff"/>'
  + '<rect x="58.25" y="14.25" width="27.5" height="39.5" fill="#36679B"/><rect x="46.25" y="58.25" width="39.5" height="27.5" fill="#fff"/>'
  + '<rect x="14.25" y="46.25" width="27.5" height="39.5" fill="#36679B"/></svg>';
const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4l2.9 2.9 6.1-6.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const RING = '<svg class="nfob-ck" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" stroke-width="1.5"/>'
  + '<path d="M12.5 20.5l5 5 10-11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// l'onda disegnata (Voce e musica): altezze fisse, messe dallo script (niente stili scritti nell'HTML: vale anche con una CSP stretta)
const WAVE_H = Array.from({ length: 56 }, (_, i) => { const x = i / 55; return (10 + 78 * Math.abs(Math.sin(x * 9.4) * Math.sin(x * 3.1 + 0.6)) * (0.55 + 0.45 * Math.sin(x * Math.PI))).toFixed(1) + '%'; });
const WAVE = '<div class="nfob-wave">' + '<i></i>'.repeat(WAVE_H.length) + '</div>';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const raf2 = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
const isStr = (s) => typeof s === 'string';
let seq = 0;

// ------------------------------------------------------------ lingue
// Campo in una lingua: se tr[lingua][campo] c'è e il suo secondo elemento è uguale al testo italiano di oggi, la traduzione;
// altrimenti l'inglese con la stessa regola; altrimenti l'italiano. Una traduzione vecchia (italiano cambiato dopo) non si vede mai.
// Campi: domanda titolo, sotto, saluto (se è un testo), titoloSe (= titoloSe.t); scelta t, altro; VIS cap, p; FINE titolo, base; riga t.
export function txt(node, field, lang) {
  if (!node || typeof node !== 'object') return '';
  const it = field === 'titoloSe' ? (node.titoloSe && node.titoloSe.t) : node[field];
  if (!isStr(it)) return '';
  if (!lang || lang === 'it') return it;
  const tr = node.tr && typeof node.tr === 'object' ? node.tr : null;
  const get = (l) => {
    const x = tr && tr[l] && typeof tr[l] === 'object' ? tr[l][field] : null;
    return Array.isArray(x) && isStr(x[0]) && x[0].trim() && x[1] === it ? x[0] : null;
  };
  return get(lang) || (lang !== 'en' && get('en')) || it;
}

// {nome} -> nome della persona. Senza nome sparisce senza lasciare segni, con la virgola o lo spazio davanti:
// «Ciao {nome}» -> «Ciao», «Il tuo Studio è pronto, {nome}.» -> «Il tuo Studio è pronto.»
function withName(s, name) {
  s = String(s || '');
  if (!name) return s.replace(/^\s*\{nome\}[\s,]*/, '').replace(/[\s,]*\{nome\}/g, '');
  return s.split('{nome}').join(name);
}

function refFromUrl() {
  try { return new URLSearchParams(location.search).get('ref') || ''; } catch (e) { return ''; }
}

// la risposta del server, controllata: solo domande con id e scelte con codice
function norm(d) {
  d = d && typeof d === 'object' ? d : {};
  const domande = (Array.isArray(d.domande) ? d.domande : [])
    .filter((q) => q && isStr(q.id) && Array.isArray(q.scelte))
    .map((q) => ({ ...q, scelte: q.scelte.filter((c) => c && isStr(c.v)) }));
  return {
    fase: d.fase && typeof d.fase === 'object' ? d.fase : {},
    domande,
    fine: d.fine && typeof d.fine === 'object' ? d.fine : {},
    nome: isStr(d.nome) ? d.nome.trim().slice(0, 40) : '',
    lang: isStr(d.lang) ? d.lang : '',
    resume: d.resume && typeof d.resume === 'object' ? d.resume : null,
  };
}

// ------------------------------------------------------------ l'onboarding
export function mountOnboarding(opts) {
  const o = opts || {};
  const PV = !!o.preview;
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base = isStr(o.mediaBase) && o.mediaBase ? o.mediaBase.replace(/\/?$/, '/') : '/studio/media/';
  const refRaw = String(o.ref !== undefined && o.ref !== null ? o.ref : refFromUrl()).trim().toLowerCase();
  const ref = REF.test(refRaw) ? refRaw : '';
  const pickLang = (l) => (LANGS.includes(l) ? l : 'en');

  let D = norm(o.data);
  let lang = pickLang(o.lang || D.lang || 'it');
  let L = UI[lang];

  // stato del giro
  let ans = {}, stack = [], cur = null, shownAt = now(), t0 = now();
  let ending = false, closed = false, lock = false, dead = false;
  let timer = 0, flowT = [], visKey = null, picks = [], opts2 = [], onGo = null, linkPre = '';
  const orders = {}, shuf = {};
  let locked = false, inerted = [];

  // ---- struttura
  const hid = 'nfob-h' + (++seq);
  const root = document.createElement('div');
  root.className = 'nfob pre';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', hid);
  if (isStr(o.device)) root.dataset.device = o.device;
  root.innerHTML = '<section class="nfob-side"><div class="nfob-brand">' + LOGO + '<b>NoonFrame</b><i></i><span>Studio</span></div>'
    + '<div class="nfob-mid"><div class="nfob-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><u></u></div>'
    + '<div class="nfob-q"></div>'
    + '<div class="nfob-ft"><button class="nfob-lnk nfob-back" type="button"></button><span class="nfob-sp"></span>'
    + '<button class="nfob-lnk nfob-skip" type="button"></button><button class="nfob-go" type="button"></button></div>'
    + '<div class="nfob-fin" role="status">' + RING + '<h2></h2><p></p></div></div></section>'
    + '<section class="nfob-vis" aria-hidden="true"></section>';
  const $ = (s) => root.querySelector(s);
  const side = $('.nfob-side'), mid = $('.nfob-mid'), bar = $('.nfob-bar'), qBox = $('.nfob-q'), ft = $('.nfob-ft');
  const backBtn = $('.nfob-back'), skipBtn = $('.nfob-skip'), goBtn = $('.nfob-go');
  const fin = $('.nfob-fin'), finH = $('.nfob-fin h2'), finP = $('.nfob-fin p'), vis = $('.nfob-vis');

  function paintLabels() {
    backBtn.textContent = L.back;
    skipBtn.textContent = L.skip;
    bar.setAttribute('aria-label', L.progress);
  }

  // ---- testi con il nome: per l'HTML il nome passa dall'escape, poi entra al posto di {nome}
  const html = (s) => withName(esc(s), esc(D.nome));
  const plain = (s) => withName(s, D.nome);

  // ---- timer del giro (si annullano con update e destroy)
  const later = (ms, fn) => { const id = setTimeout(() => { flowT = flowT.filter((x) => x !== id); if (!dead) fn(); }, ms); flowT.push(id); return id; };
  const clearFlow = () => { clearTimeout(timer); flowT.forEach(clearTimeout); flowT = []; };

  // ---- domande e regole («Chi la vede»: solo le risposte del percorso vero contano)
  const QS = () => D.domande.filter((d) => d.attiva !== false);
  const Q = (id) => QS().find((d) => d.id === id);
  const vals = (a) => (a && !a.skipped && Array.isArray(a.v) ? a.v : []);
  const passWith = (A, c) => !c || (isStr(c.q) && Array.isArray(c.in) && vals(A[c.q]).some((v) => c.in.includes(v)));

  // Percorso con le risposte date: A = risposte che contano (solo domande del percorso: una risposta rimasta da una strada
  // abbandonata con «Indietro» non conta), path = domande che si vedono o che potrebbero vedersi (dipendono da una domanda ancora
  // senza risposta). skipId: la sua risposta si considera ancora da dare (per «Continua» o «Inizia» mentre la si cambia).
  function walk(skipId) {
    const A = {}, path = [], open = new Set();
    for (const d of QS()) {
      const c = d.mostra;
      const maybe = !!(c && open.has(c.q));
      if (!maybe && !passWith(A, c)) continue;
      path.push(d.id);
      if (!maybe && ans[d.id] && d.id !== skipId) A[d.id] = ans[d.id]; else open.add(d.id);
    }
    return { A, path };
  }
  function nextAfter(id) {
    const list = QS(), A = walk().A;
    for (let j = id ? list.findIndex((d) => d.id === id) + 1 : 0; j > -1 && j < list.length; j++) if (passWith(A, list[j].mostra)) return list[j].id;
    return null;
  }
  const hasMore = (id) => { const p = walk(id).path, i = p.indexOf(id); return i > -1 && i < p.length - 1; };

  function paintBar(done) {
    const p = walk(cur).path, i = Math.max(0, p.indexOf(cur));
    const w = done ? 100 : Math.max(4, p.length ? (i / p.length) * 100 : 0);
    bar.firstChild.style.width = w.toFixed(1) + '%';
    bar.setAttribute('aria-valuenow', String(Math.round(w)));
  }

  // scelte da mostrare: accese, con «Chi la vede» che passa; a caso se la domanda lo chiede (stesso ordine per tutto il giro), fisse in fondo
  function choicesOf(d, A) {
    const ok = d.scelte.filter((c) => c.attiva !== false && passWith(A, c.mostra));
    const free = ok.filter((c) => !c.fissa), fixed = ok.filter((c) => c.fissa);
    if (d.mescola) {
      const codes = free.map((c) => c.v);
      let ord = shuf[d.id];
      if (!ord || ord.length !== codes.length || codes.some((v) => !ord.includes(v))) {
        ord = codes.slice();
        for (let i = ord.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
        shuf[d.id] = ord;
      }
      free.sort((a, b) => ord.indexOf(a.v) - ord.indexOf(b.v));
    }
    return [...free, ...fixed];
  }
  // in grigio le uscite («Altro», «No», «Nessuno», «Niente»), non le altre scelte fisse in fondo (per esempio NoonFrame)
  const soft = (c) => c.fissa === true && (isStr(c.altro) || c.sola === true || /^(altro|no|nessuno|niente)$/.test(c.v));

  // ---- parte destra: video o foto con modello e prompt
  const src = (m, ext) => esc(base + m + ext);
  function media(m) {
    if (!isStr(m) || !MEDIA.test(m)) return '';
    return RM ? '<img src="' + src(m, '.jpg') + '" alt="">'
      : '<video src="' + src(m, '.mp4') + '" poster="' + src(m, '.jpg') + '" muted autoplay loop playsinline preload="auto" tabindex="-1" aria-hidden="true"></video>';
  }
  const photos = () => '<div class="nfob-mos m3">' + ['nb-finestra', 'nb-meduse', 'nb-scarpa'].map((m) => '<div><img src="' + src(m, '.jpg') + '" alt=""></div>').join('') + '</div>';
  const tile = (v) => (v.m ? media(v.m) : v.foto ? '<img src="' + src('nb-finestra', '.jpg') + '" alt="">' : v.onda ? WAVE : '');
  const one = (v) => (v.m ? media(v.m) : v.foto ? photos() : v.onda ? WAVE : '');
  function capHTML(v) {
    const cap = txt(v, 'cap', lang), p = txt(v, 'p', lang);
    if (!cap && !p) return '';
    return '<div class="nfob-cap">' + (cap ? '<small>' + esc(cap) + '</small>' : '') + (p ? '<p>' + esc(p) + '</p>' : '') + '</div>';
  }
  function mosaic(list) {
    const c = list.filter((x) => x.vis && typeof x.vis === 'object' && !x.vis.mosaico);
    if (!c.length) return '';
    if (c.length === 1) return one(c[0].vis) + capHTML(c[0].vis);
    const cls = c.length === 2 ? 'm2' : c.length === 3 ? 'm3' : 'm4';
    return '<div class="nfob-mos ' + cls + '">' + c.slice(0, 4).map((x) => '<div>' + tile(x.vis) + '<span class="nfob-lbl">' + esc(txt(x, 't', lang)) + '</span></div>').join('') + '</div>';
  }
  function playVideo(v) { try { v.muted = true; const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* niente */ } }
  function setVis(key, h) {
    if (key === visKey) return;
    visKey = key;
    const lay = document.createElement('div');
    lay.className = 'nfob-lay';
    lay.innerHTML = h;
    lay.querySelectorAll('.nfob-wave').forEach((w) => [...w.children].forEach((b, i) => { b.style.height = WAVE_H[i]; }));
    vis.appendChild(lay);
    lay.querySelectorAll('video').forEach(playVideo);
    raf2(() => lay.classList.add('on'));
    [...vis.children].forEach((x) => {
      if (x === lay) return;
      x.classList.remove('on');
      setTimeout(() => { x.querySelectorAll('video').forEach((v) => v.pause()); x.remove(); }, 400);
    });
  }
  function visFor(d, sel) {
    const v = d.vis && typeof d.vis === 'object' ? d.vis : {};
    if (v.mosaico) {
      const ch = d.scelte.filter((c) => c.attiva !== false && c.vis);
      const last = sel && sel.length ? ch.find((c) => c.v === sel[sel.length - 1]) : null;
      if (last) return setVis(d.id + ':' + last.v + ':' + txt(last.vis, 'cap', lang) + ':' + txt(last.vis, 'p', lang), one(last.vis) + capHTML(last.vis));
      return setVis(d.id + ':tutto:' + ch.map((c) => c.v).join(','), mosaic(ch));
    }
    const kind = v.m ? 'm' + v.m : v.foto ? 'foto' : v.onda ? 'onda' : '';
    setVis(d.id + ':' + kind + ':' + txt(v, 'cap', lang) + ':' + txt(v, 'p', lang), one(v) + capHTML(v));
  }

  // ---- passi verso chi ascolta (mai nell'anteprima; chi ascolta non deve mai fermare l'onboarding)
  function step(s) {
    if (PV || typeof o.onStep !== 'function') return;
    const out = {};
    for (const [k, v] of Object.entries(s)) if (v !== undefined) out[k] = v;
    try { o.onStep(out); } catch (e) { /* niente */ }
  }
  const elapsed = () => Math.max(0, Math.min(36e5, Math.round(now() - shownAt)));

  // ---- disegno di una domanda
  let inp = null, oth = null;
  function draw(id) {
    const d = Q(id);
    if (!d) return;
    const A = walk().A;
    const list = choicesOf(d, A);
    opts2 = list;
    orders[id] = list.map((c) => c.v);
    const many = d.tipo === 'piu';
    const greet = d.saluto === true ? L.hello : isStr(d.saluto) ? txt(d, 'saluto', lang) : '';
    const alt = d.titoloSe && typeof d.titoloSe === 'object' && passWith(A, d.titoloSe.se) ? txt(d, 'titoloSe', lang) : '';
    const title = alt || txt(d, 'titolo', lang);
    const sub = txt(d, 'sotto', lang);
    const hasOther = list.some((c) => isStr(c.altro));
    qBox.innerHTML = (greet ? '<p class="nfob-hi">' + html(greet) + '</p>' : '')
      + '<h1 class="nfob-h" id="' + hid + '" tabindex="-1">' + html(title) + '</h1>'
      + (sub ? '<p class="nfob-sub">' + html(sub) + '</p>' : '')
      + '<div class="nfob-list' + (d.colonne === 2 ? ' two' : '') + '" role="group" aria-labelledby="' + hid + '">'
      + list.map((c, i) => '<button class="nfob-opt' + (soft(c) ? ' soft' : '') + (c.larga ? ' full' : '') + '" type="button" data-i="' + i + '" '
        + (many ? 'role="checkbox" aria-checked="false"' : 'aria-pressed="false"') + '><span class="nfob-t">' + esc(txt(c, 't', lang)) + '</span>' + CHECK + '</button>').join('')
      + '</div>'
      + (hasOther ? '<div class="nfob-oth"><input type="text" maxlength="80" autocomplete="off" enterkeyhint="next"></div>' : '');
    picks = [...qBox.querySelectorAll('.nfob-opt')];
    oth = qBox.querySelector('.nfob-oth');
    inp = qBox.querySelector('.nfob-oth input');
    backBtn.hidden = !stack.length;
    skipBtn.hidden = !D.fase.saltabile;
    goBtn.textContent = hasMore(id) ? L.go : L.start;
    onGo = null;

    const prev = ans[id] && !ans[id].skipped ? ans[id] : null;
    let pre = prev ? vals(prev).slice() : [];
    linkPre = '';
    if (!prev && d.link === true && ref && list.some((c) => c.v === ref)) { pre = [ref]; linkPre = ref; }
    if (inp) {
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!goBtn.hidden) goBtn.click(); } });
      if (prev && isStr(prev.altro)) inp.value = prev.altro;
    }

    if (!many) {
      visFor(d, null);
      const pick = (i, auto) => {
        const c = list[i];
        picks.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
        if (isStr(c.altro)) {
          showOther(c, auto);
          goBtn.hidden = false;
          onGo = () => answer(id, [c.v], otherVal());
          return;
        }
        hideOther();
        clearTimeout(timer);
        if (auto) { goBtn.hidden = true; onGo = null; timer = setTimeout(() => answer(id, [c.v]), AUTO_MS); }
        else { goBtn.hidden = false; onGo = () => answer(id, [c.v]); }
      };
      picks.forEach((b, i) => b.addEventListener('click', () => { if (!lock && !ending && cur === id) pick(i, true); }));
      goBtn.hidden = true;
      const pi = pre.length ? list.findIndex((c) => c.v === pre[0]) : -1;
      if (pi > -1) pick(pi, false);
    } else {
      let sel = pre.filter((v) => list.some((c) => c.v === v));
      const byV = (v) => list.find((c) => c.v === v) || {};
      const paint = () => {
        picks.forEach((b, i) => b.setAttribute('aria-checked', String(sel.includes(list[i].v))));
        const oc = sel.slice().reverse().map(byV).find((c) => isStr(c.altro));
        if (oc) showOther(oc, false); else hideOther();
        goBtn.hidden = !sel.length;
        onGo = sel.length ? () => answer(id, sel.slice(), oc ? otherVal() : undefined) : null;
        visFor(d, sel);
      };
      picks.forEach((b, i) => b.addEventListener('click', () => {
        if (lock || ending || cur !== id) return;
        const c = list[i], on = !sel.includes(c.v);
        if (on) { sel = c.sola ? [] : sel.filter((v) => !byV(v).sola); sel.push(c.v); }
        else sel = sel.filter((v) => v !== c.v);
        paint();
        if (on && isStr(c.altro) && inp) inp.focus();
      }));
      paint();
    }
    paintBar(false);
    shownAt = now();
    step({ kind: 'shown', q: id, order: orders[id].slice(), pos: stack.length + 1 });
  }
  function showOther(c, focus) {
    if (!oth || !inp) return;
    const ph = txt(c, 'altro', lang) || L.type;
    inp.placeholder = ph;
    inp.setAttribute('aria-label', ph);
    oth.classList.add('on');
    if (focus) inp.focus();
  }
  function hideOther() { if (oth) oth.classList.remove('on'); }
  const otherVal = () => (inp ? inp.value.trim().slice(0, 80) || undefined : undefined);

  // ---- risposte e movimenti
  function show(id, push) {
    clearTimeout(timer);
    if (push && cur) stack.push(cur);
    cur = id;
    lock = true;
    qBox.classList.add('out');
    later(RM ? 0 : FADE_MS, () => {
      draw(id);
      qBox.classList.remove('out');
      lock = false;
      focusTitle();
    });
  }
  function focusTitle() {
    const h = qBox.querySelector('.nfob-h');
    const a = document.activeElement;
    // il fuoco va al titolo (per la tastiera e i lettori di schermo); nell'anteprima solo se la persona sta già usando l'anteprima
    // (mentre scrive nel pannello il fuoco resta lì)
    if (!h || (PV && !(a && root.contains(a)))) return;
    try { h.focus({ preventScroll: true }); } catch (e) { /* niente */ }
  }
  function answer(id, v, altro) {
    if (ending || lock || cur !== id) return;
    clearTimeout(timer);
    const link = !!linkPre && v.length === 1 && v[0] === linkPre;
    ans[id] = { v, ...(altro ? { altro } : {}), ...(link ? { link: true } : {}) };
    step({ kind: 'answer', q: id, v: v.slice(), altro, ms: elapsed(), link: link || undefined });
    advance(id);
  }
  function skip() {
    if (ending || lock || !cur || !D.fase.saltabile) return;
    clearTimeout(timer);
    const id = cur;
    ans[id] = { v: [], skipped: true };
    step({ kind: 'skip', q: id, ms: elapsed() });
    advance(id);
  }
  function back() {
    if (ending || lock || !stack.length) return;
    clearTimeout(timer);
    step({ kind: 'back', q: cur });
    show(stack.pop(), false);
  }
  function advance(id) { const nx = nextAfter(id); if (nx) show(nx, true); else end(); }

  goBtn.addEventListener('click', () => { if (!goBtn.hidden && onGo && !lock && !ending) onGo(); });
  backBtn.addEventListener('click', back);
  skipBtn.addEventListener('click', skip);

  // tasti 1–9 per le scelte, Invio per «Continua» (sulle scelte a una sola risposta Invio la sceglie e si va avanti da soli)
  function onKey(e) {
    if (dead || closed || ending || lock || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const tg = e.target && e.target.closest ? e.target : null;
    if (tg && tg.closest('input, textarea, select, [contenteditable="true"]')) return;   // il campo «Altro» ha il suo Invio
    if (/^[1-9]$/.test(e.key) && picks[Number(e.key) - 1]) { e.preventDefault(); e.stopPropagation(); picks[Number(e.key) - 1].click(); return; }
    if (e.key !== 'Enter' || goBtn.hidden) return;
    const btn = tg && tg.closest('button, a');
    const d = Q(cur);
    if (!btn || (btn.classList.contains('nfob-opt') && d && d.tipo === 'piu')) { e.preventDefault(); goBtn.click(); }
  }
  document.addEventListener('keydown', onKey);

  // ---- la chiusura animata (circa 3 secondi): spunta, titolo parola per parola, frase sul suo problema, riquadro che si allarga
  function end() {
    if (ending) return;
    if (!PV && typeof o.onDone === 'function') { try { o.onDone({ ms: Math.max(0, Math.round(now() - t0)) }); } catch (e) { /* niente */ } }
    play();
  }
  function finLine(A) {
    const f = D.fine;
    const r = (Array.isArray(f.righe) ? f.righe : []).find((x) => x && typeof x === 'object' && x.se && passWith(A, x.se));
    return plain(r ? txt(r, 't', lang) : txt(f, 'base', lang));
  }
  function play() {
    clearFlow();
    ending = true;
    paintBar(true);
    const A = walk().A, f = D.fine;
    qBox.classList.add('out');
    ft.style.opacity = '0';
    const words = plain(txt(f, 'titolo', lang)).split(/\s+/).filter(Boolean);
    finH.innerHTML = words.map((w) => '<span>' + esc(w) + '</span>').join(' ');
    [...finH.children].forEach((s, i) => { s.style.transitionDelay = (0.3 + i * 0.07).toFixed(2) + 's'; });
    finP.textContent = finLine(A);
    fin.classList.remove('go2', 'go3');
    // a destra quello che ha scelto nella domanda della fine («Cosa vuoi creare?»), altrimenti tutte le sue scelte con un'immagine
    const mq = isStr(f.mosaico) ? Q(f.mosaico) : null;
    if (mq) {
      const s = vals(A[mq.id]);
      const all = mq.scelte.filter((c) => c.attiva !== false && c.vis);
      const ch = all.filter((c) => s.includes(c.v));
      setVis('fine:' + (ch.length ? ch : all).map((c) => c.v).join(','), mosaic(ch.length ? ch : all));
    }
    later(170, () => { mid.classList.add('ending'); raf2(() => { if (!dead) fin.classList.add('go2'); }); });
    later(1150, () => fin.classList.add('go3'));
    if (RM) { later(2200, close); return; }
    later(2450, grow);
    later(3150, close);
  }
  function grow() {
    const r = vis.getBoundingClientRect();
    Object.assign(vis.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px' });
    vis.classList.add('grow');
    side.style.opacity = '0';
    raf2(() => { if (!dead) Object.assign(vis.style, { top: '0px', left: '0px', width: innerWidth + 'px', height: innerHeight + 'px', borderRadius: '0px' }); });
  }
  function close() {
    closed = true;
    root.classList.add('off');
    unlockPage();
    later(RM ? 320 : 470, () => {
      vis.querySelectorAll('video').forEach((v) => v.pause());
      if (typeof o.onClose === 'function') { try { o.onClose(); } catch (e) { /* niente */ } }
    });
  }
  function resetView() {
    clearFlow();
    ending = false; closed = false; lock = false;
    mid.classList.remove('ending');
    fin.classList.remove('go2', 'go3');
    vis.classList.remove('grow');
    vis.removeAttribute('style');
    side.style.opacity = '';
    ft.style.opacity = '';
    qBox.classList.remove('out');
    root.classList.remove('off');
    lockPage();
  }

  // ---- la pagina sotto: non scorre e non si raggiunge con la tastiera finché l'onboarding è aperto
  function lockPage() {
    if (locked) return;
    locked = true;
    document.documentElement.classList.add('nfob-open');
    inerted = [];
    for (const n of [...document.body.children]) {
      if (n === root || n.inert || n.tagName === 'SCRIPT' || n.tagName === 'TEMPLATE') continue;
      n.inert = true;
      inerted.push(n);
    }
  }
  function unlockPage() {
    if (!locked) return;
    locked = false;
    document.documentElement.classList.remove('nfob-open');
    inerted.forEach((n) => { n.inert = false; });
    inerted = [];
  }

  // ---- risposte d'esempio (anteprima): fino alla domanda upto esclusa, oppure tutte
  function sampleFor(d, A) {
    const ok = d.scelte.filter((c) => c.attiva !== false && passWith(A, c.mostra));
    const pref = (SAMPLE[d.id] || []).filter((v) => ok.some((c) => c.v === v));
    if (pref.length) return d.tipo === 'piu' ? pref : [pref[0]];
    const plainC = ok.filter((c) => !c.fissa && !c.sola && !isStr(c.altro));
    const pool = plainC.length ? plainC : ok;
    if (!pool.length) return null;
    return d.tipo === 'piu' ? pool.slice(0, 2).map((c) => c.v) : [pool[0].v];
  }
  function fillSample(upto) {
    ans = {};
    for (const d of QS()) {
      if (d.id === upto) break;
      const A = walk().A;
      if (!passWith(A, d.mostra)) continue;
      const s = sampleFor(d, A);
      if (s) ans[d.id] = { v: s };
    }
  }

  // ---- partenza: dalla prima domanda, oppure (giro ripreso) dalla prima del percorso ancora senza risposta
  function start() {
    const list = QS();
    if (!list.length) { end(); return; }
    const r = D.resume && D.resume.answers && typeof D.resume.answers === 'object' ? D.resume.answers : null;
    if (r) {
      for (const [k, a] of Object.entries(r)) {
        if (!Q(k) || !a || typeof a !== 'object') continue;
        const v = (Array.isArray(a.v) ? a.v : isStr(a.v) ? [a.v] : []).filter(isStr);
        ans[k] = a.skipped || !v.length ? { v: [], skipped: true } : { v, ...(isStr(a.altro) && a.altro ? { altro: a.altro.slice(0, 80) } : {}) };
      }
    }
    let id = nextAfter(null);
    while (id && ans[id]) { stack.push(id); id = nextAfter(id); }
    if (!id) { end(); return; }   // aveva già risposto a tutto: manca solo la fine
    cur = id;
    draw(id);
  }

  paintLabels();
  document.body.appendChild(root);
  lockPage();
  start();
  raf2(() => { if (!dead) root.classList.remove('pre'); });
  if (!ending) focusTitle();

  return {
    // anteprima del pannello: configurazione nuova e domanda goto (id, '__fine' per la chiusura con risposte d'esempio, null = dall'inizio)
    update(data, goto) {
      if (dead) return;
      D = norm(data);
      lang = pickLang(D.lang || lang);
      L = UI[lang];
      paintLabels();
      resetView();
      ans = {}; stack = []; cur = null; t0 = now();
      const list = QS();
      if (!list.length) { qBox.innerHTML = ''; return; }
      if (goto === '__fine') { fillSample(null); cur = list[list.length - 1].id; play(); return; }
      const target = isStr(goto) && Q(goto) ? goto : list[0].id;
      fillSample(target);
      const td = Q(target);
      if (td.mostra && !passWith(walk().A, td.mostra) && isStr(td.mostra.q) && Array.isArray(td.mostra.in) && td.mostra.in.length) ans[td.mostra.q] = { v: [td.mostra.in[0]] };
      const p = walk().path;
      stack = p.slice(0, Math.max(0, p.indexOf(target))).filter((id) => ans[id]);
      cur = target;
      draw(target);
    },
    destroy() {
      if (dead) return;
      dead = true;
      clearFlow();
      document.removeEventListener('keydown', onKey);
      root.querySelectorAll('video').forEach((v) => v.pause());
      unlockPage();
      root.remove();
    },
  };
}
