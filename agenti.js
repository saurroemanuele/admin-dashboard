// Sezione "Agenti" (view `agents`, solo il proprietario): i reparti di agenti AI che lavorano su NoonFrame.
// In alto l'ufficio 3D (ufficio3d.js + Three.js, caricati solo qui), sotto: Chat (generale e una per reparto), Da vedere,
// Lavori (la catena delle modifiche: Data Analyst, Designer, controlli, Operativo), Reparti, Modelli nuovi, Attivita'. Tutti i dati arrivano dalla funzione Supabase `agenti` (solo proprietario, codice a 6 cifre).
// Testi degli agenti e degli utenti: sempre con el() (nodi di testo), link solo http/https.
(function () {
  'use strict';
  const AG_V = 6;   // si alza quando cambia ufficio3d.js (il modulo si carica con ?v=)
  const DEPTS = [
    { id: 'coordinatore', office: 'yunoly', lead: true, tag: 'Report e smistamento dei lavori', name: 'Coordinatore', short: 'Coordinatore', color: '#3987E5', role: 'Fa da tramite tra te e tutti i reparti: legge tutto, novità comprese, smista i lavori e ogni mattina ti manda il report.', freq: 'Report ogni mattina alle 8', model: 'Opus 5.5 per il report, Sonnet 5.5 in chat' },
    { id: 'legale', office: 'yunoly', tag: 'Termini, privacy, licenze, AI Act', name: 'Legale', short: 'Legale', color: '#9085E9', role: 'Termini e privacy, licenze dei modelli nuovi, email di marketing, AI Act. Sempre aggiornato: legge ogni novità della piattaforma e cerca le novità di legge.', freq: 'Lunedì e giovedì alle 7.40, e appena arrivano novità', model: 'Opus 5.5 per i giri e i verdetti, Sonnet 5.5 in chat' },
    { id: 'sicurezza', office: 'yunoly', tag: 'Database, permessi, chiavi', name: 'Sicurezza', short: 'Sicurezza', color: '#E66767', role: 'Database, permessi, chiavi in scadenza, lavori pianificati e servizi: i dati non devono poter uscire. Nel giro guarda per prime le novità.', freq: 'Ogni giorno alle 7', model: 'Sonnet 5.5' },
    { id: 'gdpr', office: 'yunoly', tag: 'Consensi, dati vecchi, fornitori', name: 'Privacy e GDPR', short: 'GDPR', color: '#199E70', role: 'Consensi, pulizia dei dati vecchi, fornitori con il DPA, disiscrizioni rispettate. Sempre aggiornato: legge ogni novità della piattaforma e quelle del Garante e dell\'EDPB.', freq: 'Ogni giorno alle 7.30, e appena arrivano novità', model: 'Sonnet 5.5 con ricerca web' },
    { id: 'segnalazioni', office: 'noonframe', team: 'clienti', tag: 'Bug e idee degli utenti', name: 'Segnalazioni', short: 'Segnalazioni', color: '#D95926', role: 'Legge bug e idee degli utenti, trova i doppioni, propone le priorità e trova quelle ferme.', freq: 'Alle 9 e alle 18, solo se è arrivato qualcosa', model: 'Sonnet 5.5' },
    { id: 'scout', office: 'noonframe', team: 'modelli', tag: 'Modelli nuovi di video, foto e audio', name: 'Scout modelli', short: 'Scout', color: '#C98500', role: 'Cerca ogni giorno modelli nuovi di video, foto e audio, solo da fornitori che possono rispettare il GDPR.', freq: 'Ogni giorno alle 6.30', model: 'Sonnet 5.5 con ricerca web' },
    { id: 'integrazione', office: 'noonframe', team: 'modelli', tag: 'Porta i modelli approvati in NoonFrame', name: 'Integrazione', short: 'Integrazione', color: '#008300', role: 'Prepara il modello approvato in NoonFrame: rotta, prezzo con almeno il 40% di margine; lo accende quando i controlli sono ok.', freq: 'Quando arriva un modello approvato', model: 'Sonnet 5.5' },
    { id: 'marketing', office: 'noonframe', team: 'modelli', tag: 'Vetrina dello Studio', name: 'Marketing prodotto', short: 'Marketing', color: '#D55181', role: 'Decide come presentare un modello nuovo nello Studio: vetrina, testi nelle 6 lingue, cosa mettere in primo piano.', freq: 'Quando entra un modello e ogni lunedì', model: 'Sonnet 5.5' },
    { id: 'analista', office: 'noonframe', team: 'prodotto', tag: 'Numeri d\'uso, cosa funziona e cosa no', name: 'Data Analyst', short: 'Analyst', color: '#0E9AA8', role: 'Guarda come le persone usano NoonFrame, solo numeri aggregati: dove si fermano i nuovi, le funzioni che non usa nessuno o che falliscono. Ti manda un report con le proposte: decidi tu quali approvare.', freq: 'Ogni giorno un controllo veloce, il lunedì il report completo', model: 'Opus 5.5 per il report, Sonnet 5.5 in chat' },
    { id: 'designer', office: 'noonframe', team: 'prodotto', tag: 'Progetta le modifiche approvate', name: 'Designer', short: 'Designer', color: '#B45BD8', role: 'Prende le proposte che hai approvato e le progetta: specifica e anteprima. Poi le passa a Legale, GDPR e Sicurezza.', freq: 'Quando approvi una proposta', model: 'Opus 5.5 per i design, Sonnet 5.5 in chat' },
    { id: 'ricerca', office: 'noonframe', team: 'clienti', screen: 'grafico', tag: 'Domande del feedback e test A/B', name: 'Ricerca utenti', short: 'Ricerca', color: '#8A9A1B', role: 'Legge i voti di Studio e i report degli altri reparti e scrive domande nuove per il riquadro delle stelle, da provare in A/B. Vanno online solo dopo il tuo ok in Feedback › Domande e test. Vince la domanda che fa rispondere più persone, mai quella che porta più stelle.', freq: 'Lunedì e giovedì alle 9.15', model: 'Sonnet 5.5' },
    { id: 'operativo', office: 'noonframe', team: 'prodotto', tag: 'Costruisce, prova e mette online', name: 'Operativo', short: 'Operativo', color: '#7C6A46', role: 'Costruisce le modifiche che hanno passato i controlli, le prova e fa gli screen. Quello che si vede o si paga aspetta il tuo ok, il resto va online da solo e lo puoi annullare.', freq: 'Quando una modifica passa i controlli', model: 'Claude Code su GitHub' },
    { id: 'architetto', office: 'yunoly', tag: 'Trasforma le idee in piani', name: 'Agent Architect', short: 'Architect', color: '#5B6CF0', role: 'Legge le idee pronte nel second brain e scrive i piani BUILD_PLAN da portare in Claude Code: specifica, costi, soglie, cosa fare se va storto, al massimo 3 decisioni per te. Progetta, non costruisce.', freq: 'Quando un\'idea è pronta per un piano', model: 'Opus 5.5 per i piani' },
    { id: 'email', office: 'yunoly', tag: 'Campagne e caselle', name: 'Email marketing', short: 'Email', color: '#9AA0A8', role: 'In arrivo: campagne e caselle dalla sezione Email.', freq: '', model: '', soon: true },
  ];
  const DEPT = Object.fromEntries(DEPTS.map((d) => [d.id, d]));
  // @ in chat: gli stessi nomi che capisce il server (funzione agenti, mentions)
  const AT_ALIAS = { privacy: 'gdpr', legal: 'legale', security: 'sicurezza', feedback: 'segnalazioni', modelli: 'scout', coordinatrice: 'coordinatore', coord: 'coordinatore', mkt: 'marketing', integratore: 'integrazione', architect: 'architetto', architetta: 'architetto', piani: 'architetto',
    analyst: 'analista', analisi: 'analista', dati: 'analista', data: 'analista', design: 'designer', grafica: 'designer', ops: 'operativo', operations: 'operativo', sviluppo: 'operativo',
    ux: 'ricerca', research: 'ricerca', ricercatore: 'ricerca', ricercatrice: 'ricerca', domande: 'ricerca', sondaggi: 'ricerca' };
  const atId = (w) => { w = String(w || '').toLowerCase(); return w === 'tutti' || w === 'all' ? 'tutti' : DEPT[w] && !DEPT[w].soon ? w : AT_ALIAS[w] || null; };
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ST = {
    spento: ['Spento', 'no'], ok: ['Tutto ok', 'done'], lavora: ['Al lavoro', 'queued'], attenzione: ['Da vedere', 'new'], problema: ['Problema', 'bad'],
  };
  const SEV = { critico: ['Critico', 'bad'], attenzione: ['Da vedere', 'new'], info: ['Info', 'queued'], ok: ['Ok', 'done'] };
  const KIND = { controllo: 'Controllo', proposta: 'Proposta', azione: 'Fatto da solo', compito: 'Passaggio', report: 'Report' };
  const STAGES = [['trovato', 'Trovati'], ['controlli', 'Controlli'], ['integrazione', 'Integrazione'], ['marketing', 'Vetrina'], ['attivo', 'Attivi']];
  // [id, nome, nome corto per il telefono]
  const TABS = [['chat', 'Chat'], ['todo', 'Da vedere'], ['lavori', 'Lavori'], ['reparti', 'Reparti'], ['modelli', 'Modelli nuovi', 'Modelli'], ['attivita', 'Attività']];
  SUB.Agenti = 'Il tuo team di agenti AI su NoonFrame. Tocca una scrivania per parlare con un reparto, il tavolo al centro per parlare con tutti.';

  // from: la scheda da cui hai aperto una chat sul telefono (la freccia indietro ci torna)
  const A = S.ag = { st: null, off: false, offWhy: '', tab: 'chat', from: '', thread: 'generale', msgs: {}, more: {}, draft: {}, sending: '', conv: false, seenH: null, seenM: {}, menu: false, openDept: '', room: 'tutto',
    chg: {}, rep: {}, note: {}, ask: {}, dev: {}, coh: {}, open: {}, win: null, busy: '' };   // modifiche e report aperti, note che stai scrivendo
  let office = null, officeErr = '', officeLoading = null, officeSig = '', root = null, pollT = 0, convFor = '', convHost = null, headEl = null;
  // sul computer la chat sta sempre a destra (colonna fissa); sul telefono e' una scheda
  const desk = () => !MOBILE.matches, chatShown = () => desk() || A.tab === 'chat';
  const officeHost = el('div', { class: 'ag3' });
  const MOBILE = window.matchMedia('(max-width: 900px)');
  // icone a linea (stesso tratto di quelle del pannello)
  const IC = { back: 'M15 5l-7 7 7 7', send: 'M12 19V5M5.5 11.5L12 5l6.5 6.5', next: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6' };
  const ico = (d, w) => { const s = svgEl('svg', { viewBox: '0 0 24 24', width: w || 20, height: w || 20, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };

  // ---------------------------------------------------------------- server
  async function call(op, body, again) {
    let res;
    try { res = await sb.functions.invoke('agenti', { body: Object.assign({ op }, body || {}) }); } catch (e) { throw { code: 'net' }; }
    if (res.error) {
      const ctx = res.error.context; let code = '';
      if (ctx && typeof ctx.json === 'function') { try { const j = await ctx.json(); code = j && j.error; } catch (e) { /* */ } }
      // il server chiede di nuovo il codice a 6 cifre (admin_api.panel_gate): finestra del codice, poi si riprova una volta
      if (gateOf(code) && !again && await reauth(gateOf(code))) return call(op, body, true);
      if (gateOf(code)) code = 'auth';
      throw { code: code || (ctx && ctx.status === 404 ? 'missing' : 'net'), status: ctx && ctx.status };
    }
    return res.data;
  }
  function why(e) {
    const c = e && e.code;
    if (c === 'mfa_required' || c === 'auth') return 'Accesso scaduto: entra di nuovo.';
    if (c === 'no_perm') return 'Gli agenti li può usare solo il proprietario.';
    if (c === 'budget') return 'Tetto di spesa del mese raggiunto: gli agenti sono fermi fino al 1° del mese.';
    if (c === 'paused') return 'Gli agenti sono fermi: premi "Riaccendi tutti" per farli ripartire.';
    if (c === 'busy') return 'Il reparto sta già lavorando: riprova tra poco.';
    if (c === 'off') return 'Questo reparto è spento: accendilo da Reparti.';
    if (c === 'too_long') return 'Il messaggio è troppo lungo: accorcialo un po\'.';
    if (c === 'no_undo') return 'Questa azione non si può più annullare.';
    if (c === 'serve_la_nota') return 'Scrivi prima cosa cambieresti.';
    if (c === 'gia_decisa' || c === 'azione_non_possibile') return 'Questa modifica nel frattempo è andata avanti: guarda a che punto è.';
    if (c === 'chiuso') return 'Questo reparto è chiuso: riaprilo da Reparti.';
    if (c === 'github_non_collegato') return 'L\'Operativo non è ancora collegato a GitHub.';
    if (c === 'github') return 'GitHub non ha risposto: riprova tra poco.';
    if (c === 'unione_non_riuscita') return 'Non sono riuscito a metterla online: riprova o chiedi all\'Operativo.';
    if (c === 'troppi_tentativi') return 'Troppi tentativi su questa modifica: falla riprogettare dal Designer.';
    if (c === 'niente_da_unire') return 'Non c\'è niente da mettere online per questa modifica.';
    if (c === 'modifica' || c === 'report') return 'Non la trovo più: aggiorna la pagina.';
    if (c === 'prodotto_spento') return 'I reparti di prodotto non sono ancora accesi.';
    if (c === 'missing' || c === 'net') return 'Il server degli agenti non risponde: riprova tra poco.';
    return 'Qualcosa non è andato: riprova tra poco.';
  }

  async function loadState(force) {
    try {
      const st = await call('state');
      const first = !A.st;
      A.st = st; A.off = false; A.offWhy = '';
      animateNews(st, first);
    } catch (e) {
      if (!A.st || e.code === 'missing' || e.code === 'net') { A.off = true; A.offWhy = (e.code === 'missing' || e.code === 'net') ? '' : why(e); }
      else if (force) toast(why(e));
    }
  }

  // passaggi di lavoro nuovi: un documento vola tra le scrivanie; messaggi nuovi: nuvoletta sopra chi ha scritto
  function animateNews(st, first) {
    const hs = st.handoffs || [];
    if (!A.seenH) A.seenH = new Set();
    let delay = 0;
    for (const h of hs.slice().reverse()) {
      if (A.seenH.has(h.id)) continue;
      A.seenH.add(h.id);
      const fresh = Date.now() - new Date(h.at).getTime() < (first ? 120e3 : 15 * 60e3);
      if (fresh && office) { const d = DEPT[h.from] || {}; setTimeout(() => office && office.flyDoc(h.from, h.to, d.color), delay); delay += 450; }
    }
    for (const t of st.threads || []) {
      const l = t.last; if (!l) continue;
      const prev = A.seenM[t.id];
      A.seenM[t.id] = l.id;
      if (first || prev === l.id || l.author === 'tu' || !office) continue;
      if (t.id === 'generale') { office.say(DEPT[l.author] ? l.author : 'generale', plain(l.body)); office.update(Object.assign(statusMap(), { generale: { pulse: true, unread: t.unread || 0 } })); }
      else office.say(t.id, plain(l.body));
      if (A.msgs[t.id]) refreshThread(t.id);
    }
  }

  function agents() { return (A.st && A.st.agents) || []; }
  function agentOf(id) { return agents().find((a) => a.id === id) || null; }
  // un reparto si usa (chat, @, ufficio) se il server lo conosce e non l'hai chiuso
  const closedDept = (id) => { const a = agentOf(id); return !!(a && a.closed); };
  const usable = (d) => !!d && !d.soon && (!A.st || A.off || !!agentOf(d.id)) && !closedDept(d.id);
  function statusOf(id) {
    if (A.off || DEPT[id] && DEPT[id].soon) return 'spento';
    const a = agentOf(id); if (!a) return 'spento';
    if (!a.enabled || a.closed || (A.st && A.st.paused)) return 'spento';
    if (id === 'operativo' && !A.st.ops_on) return 'spento';   // ha un interruttore suo
    return ST[a.status] ? a.status : 'ok';
  }
  // per l'ufficio: con gli agenti in pausa restano seduti (schermo spento), un reparto spento lascia la sedia vuota
  function statusMap() {
    const m = {}, th = Object.fromEntries(((A.st && A.st.threads) || []).map((t) => [t.id, t.unread || 0]));
    for (const d of DEPTS) {
      const a = agentOf(d.id), s = statusOf(d.id);
      if (A.off && !d.soon) { m[d.id] = { status: 'attesa', label: 'In attesa' }; continue; }
      if (A.st && A.st.paused && a && a.enabled) { m[d.id] = { status: 'fermo', label: 'In pausa', unread: th[d.id] }; continue; }
      m[d.id] = { status: s, label: s === 'spento' ? 'Spento' : (a && a.label) || ST[s][0], unread: th[d.id] };
    }
    m.generale = { unread: th.generale };
    return m;
  }

  // ---------------------------------------------------------------- ufficio 3D
  // In DEPTS: `office` = in quale ufficio siede, `team` = la fila dentro l'ala di un'app (modelli, prodotto, clienti), `lead` = accanto
  // alla sala riunioni. I posti li calcola ufficio3d.js: per un reparto nuovo basta aggiungerlo a DEPTS.
  // Le scrivanie: i reparti aperti; quelli che il server non conosce ancora restano "in arrivo" (scrivania pronta, nessuno seduto).
  const officeDepts = () => DEPTS.filter((d) => !closedDept(d.id)).map((d) => (!d.soon && A.st && !A.off && !agentOf(d.id) ? Object.assign({}, d, { soon: true }) : d));
  const deskSig = () => officeDepts().map((d) => d.id + (d.soon ? '?' : '')).join(',');
  // stato dei reparti e tabellone dei lavori; se cambia l'elenco dei reparti (chiuso, riaperto, nuovo) l'ufficio si ridisegna con i posti giusti
  function syncOffice() {
    if (!office) return;
    if (deskSig() !== officeSig) { try { office.destroy(); } catch (e) { /* */ } office = null; startOffice(); return; }
    office.update(statusMap());
    if (!office.board) return;
    const p = prod(), all = (p && p.changes) || [];
    office.board(p ? { on: opsOn(), steps: FLOW.map((k) => ({ label: STAGE[k][0], n: all.filter((c) => c.stage === k).length, tone: k === 'proposta' || k === 'anteprima' ? 'tu' : k === 'online' ? 'ok' : '' })) } : null);
  }
  function startOffice() {
    if (office || officeLoading || officeErr) return;
    const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
    if (!gl) { officeErr = 'Questo dispositivo non mostra il 3D: i reparti sono comunque qui sotto.'; paintOfficeMsg(); return; }
    officeLoading = import('/ufficio3d.js?v=' + AG_V).then((mod) => {
      officeLoading = null;
      if (S.view !== 'agents') return;
      A.room = 'tutto';
      officeSig = deskSig();
      office = mod.mount(officeHost, { depts: officeDepts(), brain: allowed('brain'), onPick: pick, onRoom: (r) => { A.room = r; paintRooms(); } });
      syncOffice();
      paintOfficeMsg(); paintRooms();
    }).catch((e) => { console.error(e); officeLoading = null; officeErr = 'L\'ufficio 3D non si è caricato: ricarica la pagina.'; paintOfficeMsg(); });
  }
  function stopOffice() {
    if (office) { try { office.destroy(); } catch (e) { /* */ } office = null; }
    clearTimeout(pollT); pollT = 0;
  }
  // pulsanti per andare da un ufficio all'altro (Tutto, Yunoly, NoonFrame e le prossime app)
  const ROOM_ICON = { yunoly: '/yunoly-logo.png', noonframe: '/apps/noonframe.png' };
  function paintRooms() {
    const box = root && root.querySelector('.ag3-rooms'); if (!box) return;
    if (!office || !office.rooms) { box.hidden = true; return; }
    const cur = A.room || 'tutto';
    rc(box, [{ id: 'tutto', name: 'Tutto' }, ...office.rooms].map((r) => el('button', { type: 'button', class: 'ag3-room' + (cur === r.id ? ' on' : ''), 'aria-pressed': String(cur === r.id), title: r.id === 'tutto' ? 'Vedi tutti gli uffici' : 'Vai nell\'ufficio ' + r.name,
      onclick: () => { if (office) office.goTo(r.id); } }, ROOM_ICON[r.id] ? el('img', { src: ROOM_ICON[r.id], alt: '', width: 16, height: 16 }) : null, r.name)));
    box.hidden = false;
  }
  function paintOfficeMsg() {
    const m = root && root.querySelector('.ag3-msg'); if (!m) return;
    m.textContent = officeErr || (office ? '' : 'Sto preparando l\'ufficio…'); m.hidden = !!office && !officeErr;
  }
  function pick(id) {
    if (id === 'brain') { if (allowed('brain')) go('brain'); return; }   // la teca nella sede apre la sezione Second brain
    if (id === 'lavori') { A.tab = 'lavori'; A.conv = false; A.from = ''; paint(); const t = root && root.querySelector('.ag-tabs'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' }); return; }   // il tabellone apre la scheda Lavori
    if (DEPT[id] && !DEPT[id].soon && !usable(DEPT[id])) { toast(DEPT[id].name + (closedDept(id) ? ' è chiuso: si riapre da Reparti.' : ' arriva presto.')); return; }
    if (id === 'email') { if (allowed('mail')) go('mail'); else toast('Email marketing arriva presto.'); return; }
    openThread(id);   // sul telefono la chat si apre a tutto schermo
    if (office) office.focus(id);
    if (desk()) { const ta = root && root.querySelector('.ag-side .ag-ta'); if (ta) ta.focus({ preventScroll: true }); }
  }

  // ---------------------------------------------------------------- poll: piu' spesso quando qualcuno lavora
  function schedule() {
    clearTimeout(pollT);
    if (S.view !== 'agents') return;
    const busy = A.sending || agents().some((a) => a.status === 'lavora');
    pollT = setTimeout(async () => {
      if (S.view !== 'agents') return;
      if (document.hidden) { schedule(); return; }
      await loadState(false); paint(); schedule();
    }, A.off ? 300000 : busy ? 8000 : 40000);   // server non ancora acceso: si riprova ogni 5 minuti (e con Aggiorna)
  }

  // ---------------------------------------------------------------- testo degli agenti: paragrafi, elenchi, grassetto, link (tutto come testo)
  const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  function inline(s) {
    const out = []; const re = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+|(?<![\w.@])@[A-Za-zàèéìòù]+)/g; let i = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > i) out.push(s.slice(i, m.index));
      const t = m[0];
      if (t.startsWith('**')) out.push(el('b', null, t.slice(2, -2)));
      else if (t.startsWith('`')) out.push(el('code', null, t.slice(1, -1)));
      else if (t.startsWith('@')) { const id = atId(t.slice(1)); out.push(id ? atChip(id) : t); }
      else { const h = safeUrl(t.replace(/[.,;:]+$/, '')); out.push(h ? el('a', { href: h, target: '_blank', rel: 'noopener noreferrer' }, t) : t); }
      i = m.index + t.length;
    }
    if (i < s.length) out.push(s.slice(i));
    return out;
  }
  function md(text) {
    const blocks = String(text || '').replace(/\r/g, '').split(/\n{2,}/), out = [];
    for (const b of blocks) {
      const lines = b.split('\n').filter((l) => l.trim());
      if (!lines.length) continue;
      if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) out.push(el('ul', null, lines.map((l) => el('li', null, inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))))));
      else for (const l of lines) out.push(/^#{1,4}\s/.test(l) ? el('h4', null, inline(l.replace(/^#{1,4}\s+/, ''))) : el('p', null, inline(l)));
    }
    return out;
  }

  const money = (v) => (+v || 0).toLocaleString('it-IT', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const hhmm = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
  const nextText = (iso) => {
    if (!iso) return 'Quando lo chiamano';
    const d = new Date(iso), now = new Date();
    const day = d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' }), today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
    const tom = new Date(now.getTime() + 86400e3).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
    const h = hhmm(iso).replace(':', '.');
    if (d < now) return 'A breve';
    return day === today ? 'Oggi alle ' + h : day === tom ? 'Domani alle ' + h : d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Europe/Rome' }) + ' alle ' + h;
  };
  // testo per le nuvolette dell'ufficio: senza simboli di formattazione
  const plain = (t) => String(t || '').replace(/\*\*|`/g, '').replace(/^#{1,4}\s+/gm, '').replace(/\n\s*([-*•]|\d+[.)])\s+/g, ' · ').replace(/\s+/g, ' ').trim();
  const dot = (c) => el('i', { class: 'ag-dot', style: '--dc:' + c });
  const av = (id) => { const d = DEPT[id]; return el('span', { class: 'ag-av', style: '--dc:' + (d ? d.color : 'var(--text3)') }, d ? d.short.charAt(0) : (id === 'tu' ? (ME && (ME.name || ME.email) || 'T').charAt(0).toUpperCase() : 'S')); };
  const who = (id) => id === 'tu' ? 'Tu' : id === 'sistema' ? 'Sistema' : DEPT[id] ? DEPT[id].name : id;

  // ---------------------------------------------------------------- @ nei messaggi: etichetta colorata, toccandola la scheda del reparto
  function atChip(id) {
    if (id === 'tutti') return el('span', { class: 'ag-at ag-at-all', title: 'Tutti i reparti' }, '@tutti');
    const d = DEPT[id];
    return el('button', { class: 'ag-at', type: 'button', style: '--dc:' + d.color, title: d.name, onclick: (e) => { e.stopPropagation(); atCard(id, e.currentTarget); } }, '@' + d.short);
  }
  let cardEl = null;
  function closeCard() { if (cardEl) { cardEl.remove(); cardEl = null; } }
  function atCard(id, anchor) {
    const same = cardEl && cardEl.dataset.id === id && cardEl._from === anchor; closeCard(); if (same) return;
    if (!desk()) { deptSheet(id); return; }   // sul telefono la scheda sale dal basso
    const d = DEPT[id], a = agentOf(id);
    cardEl = el('div', { class: 'ag-atc', role: 'dialog', 'aria-label': d.name, 'data-id': id },
      el('div', { class: 'ag-atc-h' }, avS(id), el('div', null, el('b', null, d.name), el('small', null, subLine(id)))),
      el('p', null, d.role),
      a && a.last_run ? el('p', { class: 'ag-atc-l' }, 'Ultimo giro ' + when(a.last_run.at) + (a.last_run.summary ? ': ' + plain(a.last_run.summary).slice(0, 140) : '')) : null,
      el('div', { class: 'ag-atc-a' },
        A.thread !== id ? el('button', { class: 'btn sm primary', type: 'button', onclick: () => { closeCard(); openThread(id); } }, 'Apri la chat') : null,
        A.thread !== id && A.thread !== 'generale' ? el('button', { class: 'btn sm', type: 'button', onclick: () => { closeCard(); insertAt(id); } }, 'Chiamalo qui') : null,
        A.thread === 'generale' ? el('button', { class: 'btn sm', type: 'button', onclick: () => { closeCard(); insertAt(id); } }, 'Scrivigli qui') : null));
    cardEl._from = anchor;
    document.body.append(cardEl); placeCard();
    const f = cardEl.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  // la scheda sta sotto la @ (sopra se sotto non c'e' posto); scorrendo la segue, si chiude quando la @ esce dallo schermo
  function placeCard() {
    if (!cardEl) return;
    const a = cardEl._from; if (!a || !a.isConnected) { closeCard(); return; }
    const r = a.getBoundingClientRect(), w = cardEl.offsetWidth, h = cardEl.offsetHeight;
    if (r.bottom < 0 || r.top > innerHeight || !r.width) { closeCard(); return; }
    const x = Math.max(8, Math.min(r.left, innerWidth - w - 8)), below = r.bottom + 6 + h < innerHeight - 8;
    cardEl.style.left = x + 'px'; cardEl.style.top = (below ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
  }
  document.addEventListener('pointerdown', (e) => { if (cardEl && !e.target.closest('.ag-atc') && !e.target.closest('.ag-at')) closeCard(); }, true);
  document.addEventListener('keydown', (e) => { if (cardEl && e.key === 'Escape') { e.stopPropagation(); closeCard(); } }, true);
  document.addEventListener('scroll', (e) => { if (cardEl && !(e.target.closest && e.target.closest('.ag-atc'))) placeCard(); }, true);
  window.addEventListener('resize', () => placeCard());
  // mette "@reparto " nel campo della chat aperta, dove c'e' il cursore
  function insertAt(id) {
    const ta = root && root.querySelector((desk() ? '.ag-side' : '.ag-pane') + ' .ag-conv .ag-ta'); if (!ta) return;
    const c = ta.selectionStart != null && document.activeElement === ta ? ta.selectionStart : ta.value.length, v = ta.value;
    const pre = v.slice(0, c), ins = (pre && !/\s$/.test(pre) ? ' ' : '') + '@' + id + ' ';
    ta.value = pre + ins + v.slice(c); ta.focus(); const p = c + ins.length; ta.setSelectionRange(p, p);
    ta.dispatchEvent(new Event('input'));
  }

  // ---------------------------------------------------------------- telefono: foglio che sale dal basso (dettagli di un reparto, stato e spesa)
  // Sta sopra la chat a tutto schermo e sotto la barra in basso del pannello, come il foglio "Menu"; si chiude
  // toccando fuori, con Esc, trascinandolo giu' o toccando una barra.
  let sheetEl = null;
  function openSheet(key, build) {
    closeCard();
    if (sheetEl) { sheetEl.remove(); sheetEl = null; }
    const panel = el('div', { class: 'ag-sh', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
    sheetEl = el('div', { class: 'ag-sheet', 'data-k': key, onclick: (e) => { if (e.target === e.currentTarget) closeSheet(); } }, panel);
    sheetEl._build = build; sheetEl._panel = panel;
    fillSheet(); document.body.append(sheetEl); syncBody(); dragSheet(panel);
    void sheetEl.offsetWidth; sheetEl.classList.add('on');
    panel.focus({ preventScroll: true });
  }
  function fillSheet() {
    if (!sheetEl) return;
    const p = sheetEl._panel, top = p.scrollTop;
    rc(p, el('div', { class: 'ag-grab', 'aria-hidden': 'true' }), sheetEl._build());
    p.scrollTop = top;
    const h = p.querySelector('.ag-shh b'); if (h) p.setAttribute('aria-label', h.textContent);
  }
  function closeSheet() {
    if (!sheetEl) return;
    const s = sheetEl; sheetEl = null;
    s._panel.style.transform = ''; s.classList.remove('on'); s.style.pointerEvents = 'none';
    setTimeout(() => s.remove(), 300); syncBody();
  }
  function dragSheet(p) {
    let y0 = null, dy = 0;
    p.addEventListener('touchstart', (e) => { y0 = p.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    p.addEventListener('touchmove', (e) => {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0) { p.style.transform = ''; return; }
      p.style.transition = 'none'; p.style.transform = 'translateY(' + Math.round(dy) + 'px)';
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const end = () => { if (y0 == null) return; y0 = null; p.style.transition = ''; if (dy > 90) closeSheet(); else p.style.transform = ''; };
    p.addEventListener('touchend', end); p.addEventListener('touchcancel', end);
  }
  document.addEventListener('keydown', (e) => { if (sheetEl && e.key === 'Escape') { e.stopPropagation(); closeSheet(); } }, true);
  document.addEventListener('pointerdown', (e) => { if (sheetEl && e.target.closest && e.target.closest('.tabbar, .mbar')) closeSheet(); }, true);
  // classi sul body: chat a tutto schermo aperta (niente "tira giu' per aggiornare" li' dentro)
  function syncBody() {
    const conv = S.view === 'agents' && !!root && !desk() && A.tab === 'chat' && A.conv;
    document.body.classList.toggle('ag-convon', conv);
    document.body.classList.toggle('no-ptr', conv || !!sheetEl);
    if (!conv) document.body.classList.remove('ag-kbon');
  }
  // tastiera aperta (iPhone e Android): la chat si adatta allo spazio che resta, cosi' il campo non finisce sotto la tastiera
  const VV = window.visualViewport;
  function kbFit() {
    if (!VV) return;
    const open = document.body.classList.contains('ag-convon') && innerHeight - VV.height > 120;
    const was = document.body.classList.contains('ag-kbon');
    if (open) { const s = document.documentElement.style; s.setProperty('--ag-vt', VV.offsetTop + 'px'); s.setProperty('--ag-vh', VV.height + 'px'); }
    document.body.classList.toggle('ag-kbon', open);
    if (open && !was) { const b = root && root.querySelector('.ag-pane .ag-msgs'); if (b) b.scrollTop = b.scrollHeight; }
  }
  if (VV) { VV.addEventListener('resize', kbFit); VV.addEventListener('scroll', kbFit); }

  // stato in breve, accanto al titolo sul telefono
  function phoneState() {
    if (A.off) return ['Non accesi', 'no'];
    if (!A.st) return ['…', 'no'];
    if (A.st.paused) return ['In pausa', 'no'];
    if (+A.st.spent_usd >= +A.st.cap_usd) return ['Tetto raggiunto', 'bad'];
    return overall();
  }
  function statusSheet() {
    const [t, c] = phoneState(), st = A.st, paused = !!(st && st.paused);
    const out = [el('div', { class: 'ag-shh' }, el('div', null, el('b', null, 'Agenti'), el('small', null, el('i', { class: 'ag-stc-d ' + c }), t)))];
    if (A.off) out.push(el('p', { class: 'ag-shp' }, A.offWhy || 'Il server è pronto ma non ancora pubblicato: l\'ufficio si accende da solo appena lo è.'));
    if (st) {
      const cap = +st.cap_usd || 50, sp = +st.spent_usd || 0, p = Math.min(100, sp / cap * 100);
      out.push(el('div', { class: 'ag-kv' }, el('div', { class: 'ag-kv-r ag-kv-bud' }, el('span', null, 'Spesa del mese'), el('b', null, money(sp) + ' di ' + money(cap)),
        el('i', null, el('b', { style: 'width:' + p.toFixed(1) + '%', class: p >= 90 ? 'hi' : '' })))));
      if (paused) out.push(el('p', { class: 'ag-shp' }, 'Niente giri e niente risposte finché non li riaccendi.'));
      else if (sp >= cap) out.push(el('p', { class: 'ag-shp' }, 'Ripartono da soli il 1° del mese.'));
      const oa = agentOf('operativo');
      out.push(el('div', { class: 'ag-kv' },
        el('label', { class: 'ag-kv-r ag-kv-sw' }, el('span', null, 'Reparti'), swEl(!paused, false, 'Reparti accesi', (e) => setPaused(!e.target.checked, e.target))),
        oa && !oa.closed ? el('label', { class: 'ag-kv-r ag-kv-sw' }, el('span', null, 'Operativo'), swEl(opsOn(), paused, 'Operativo acceso', (e) => setOps(e.target.checked, e.target))) : null));
    }
    out.push(el('p', { class: 'ag-shn' }, 'Tocca una scrivania per parlare con un reparto.'));
    return out;
  }
  function deptSheet(id) { if (usable(DEPT[id])) openSheet('dept:' + id, () => deptSheetBody(id)); }
  function deptSheetBody(id) {
    const d = DEPT[id], a = agentOf(id), s = statusOf(id), lr = a && a.last_run, paused = !!(A.st && A.st.paused);
    const inConv = A.tab === 'chat' && A.conv;
    const kv = (k, v, cls) => el('div', { class: 'ag-kv-r' }, el('span', null, k), el('b', cls ? { class: cls } : null, v));
    const acts = [];
    if (!(inConv && A.thread === id)) acts.push(el('button', { class: 'btn primary', type: 'button', onclick: () => { closeSheet(); openThread(id); } }, 'Apri la chat'));
    if (inConv && A.thread !== id) acts.push(el('button', { class: 'btn', type: 'button', onclick: () => { closeSheet(); insertAt(id); } }, A.thread === 'generale' ? 'Scrivigli qui' : 'Chiamalo qui'));
    acts.push(el('button', { class: 'btn', type: 'button', disabled: A.off || s === 'spento' || s === 'lavora' || paused, onclick: () => runNow(id) }, s === 'lavora' ? 'Al lavoro…' : 'Fai un giro adesso'));
    return [
      el('div', { class: 'ag-shh' }, avS(id), el('div', null, el('b', null, d.name), el('small', null, subLine(id)))),
      el('p', { class: 'ag-shp' }, d.role),
      el('div', { class: 'ag-sha' }, acts),
      el('div', { class: 'ag-kv' },
        kv('Prossimo giro', !a || !a.enabled ? 'Spento' : paused ? 'In pausa' : nextText(a.next_run_at)),
        kv('Speso', a ? money(a.spent_usd) + ' questo mese' : '—'),
        kv('Modello', (a && a.model_label) || d.model),
        a && a.news_mode ? kv('Novità', a.news_unread ? a.news_unread + ' da leggere' : 'Aggiornato su tutto', a.news_unread ? 'ag-nw-un' : 'ag-nw-ok') : null,
        a && a.open_items ? kv('Da vedere', String(a.open_items)) : null,
        el('label', { class: 'ag-kv-r ag-kv-sw' }, el('span', null, 'Reparto acceso'),
          id === 'operativo' ? swEl(opsOn(), A.off || !a || paused, 'Reparto acceso', (e) => setOps(e.target.checked, e.target)) : swEl(a && a.enabled, A.off || !a, 'Reparto acceso', (e) => setEnabled(id, e.target.checked)))),
      lr ? el('div', { class: 'ag-dx-last' }, el('small', null, 'Ultimo giro ' + when(lr.at)), lr.summary ? el('p', null, lr.summary) : null) : null,
      a && !A.off ? el('div', { class: 'ag-shx' },
        a.enabled || s === 'lavora' ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => stopDept(id) }, 'Termina') : null,
        el('button', { class: 'btn sm ghost', type: 'button', onclick: () => closeDept(id) }, 'Chiudi reparto')) : null,
    ];
  }

  // ---------------------------------------------------------------- pagina
  function build(main) {
    root = el('div', { class: 'ag-body body', 'data-ag': '' }, el('div', { class: 'ag-left' },
      el('div', { class: 'ag-banner', hidden: true }),
      el('section', { class: 'ag-office', 'aria-label': 'Ufficio 3D' }, officeHost,
        el('div', { class: 'ag3-msg' }, 'Sto preparando l\'ufficio…'),
        el('nav', { class: 'ag3-rooms', 'aria-label': 'Uffici', hidden: true }),
        el('div', { class: 'ag3-ui' },
          el('span', { class: 'ag3-hint' }, 'Trascina per girare · tasto destro per spostarti · doppio clic per entrare'),
          el('span', { class: 'ag3-btns' },
            el('button', { class: 'btn sm ag3-full', type: 'button', 'aria-pressed': 'false', onclick: () => toggleFull() }, 'Schermo intero')))),
      el('div', { class: 'ag-tabs' }), el('div', { class: 'ag-pane' })),
      el('aside', { class: 'ag-side', 'aria-label': 'Chat con i reparti' }));
    headEl = el('div', { class: 'head ag-head' }, el('div', { class: 'ttl' }, el('h1', null, 'Agenti'), el('p', null, SUB.Agenti)), el('div', { class: 'ag-hr' }));
    rc(main, headEl, root); placeHead();
    convFor = ''; convHost = null;
    paintOfficeMsg(); paintRooms();
    startOffice();
  }
  // sul computer il titolo sta nella colonna di sinistra, cosi' la chat a destra usa tutta l'altezza
  // l'ufficio a tutto schermo (Esc per uscire): nel riquadro il campus resta piccolo
  function toggleFull(on) {
    const box = root && root.querySelector('.ag-office'); if (!box) return;
    on = on == null ? !box.classList.contains('full') : on;
    box.classList.toggle('full', on); document.body.classList.toggle('ag-fullon', on);
    const b = box.querySelector('.ag3-full'); if (b) { b.textContent = on ? 'Chiudi' : 'Schermo intero'; b.setAttribute('aria-pressed', String(on)); }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('ag-fullon')) toggleFull(false); });
  function placeHead() {
    if (!headEl || !root || !root.parentNode) return;
    const left = root.querySelector('.ag-left');
    if (desk()) { if (headEl.parentNode !== left) left.insertBefore(headEl, left.firstChild); }
    else if (headEl.parentNode !== root.parentNode) root.parentNode.insertBefore(headEl, root);
  }
  function render(main) {
    if (!root || !main.contains(root)) build(main);
    paint();
    schedule();
  }
  function paint() {
    if (!root || !document.body.contains(root)) return;
    if (A.thread !== 'generale' && !usable(DEPT[A.thread])) { A.thread = 'generale'; A.conv = false; }   // reparto chiuso nel frattempo
    paintHead(); paintBanner(); paintTabs();
    syncOffice();
    const pane = root.querySelector('.ag-pane'), side = root.querySelector('.ag-side');
    const tabPane = () => { if (convHost === pane) { convFor = ''; convHost = null; } pane.className = 'ag-pane'; rc(pane, A.tab === 'todo' ? todoPane() : A.tab === 'lavori' ? lavoriPane() : A.tab === 'reparti' ? deptPane() : A.tab === 'modelli' ? modelsPane() : activityPane()); };
    if (desk()) { if (A.tab === 'chat') A.tab = 'todo'; paintChat(side); tabPane(); closeSheet(); syncBody(); paintWin(); return; }
    if (side.firstChild) { if (convHost === side) { convFor = ''; convHost = null; } side.className = 'ag-side'; rc(side); }
    if (A.tab === 'chat') paintChat(pane); else tabPane();
    syncBody(); fillSheet(); paintWin();
  }
  // la finestra aperta (modifica o report) segue i dati: si ridisegna solo se e' cambiato qualcosa
  function paintWin() { fillWin(); if (winEl && A.win && A.win.k === 'chg') loadChange(A.win.id); }
  function overall() {
    if (A.off) return ['Server spento', 'no'];
    if (!A.st) return ['…', 'no'];
    if (A.st.paused) return ['Fermi', 'new'];
    const ss = DEPTS.filter(usable).map((d) => statusOf(d.id));
    const bad = ss.filter((s) => s === 'problema').length, warn = ss.filter((s) => s === 'attenzione').length;
    if (bad) return [bad === 1 ? '1 problema' : bad + ' problemi', 'bad'];
    if (warn) return [warn + ' da vedere', 'new'];
    if (ss.includes('lavora')) return ['Al lavoro', 'queued'];
    return ['Tutto ok', 'done'];
  }
  function paintHead() {
    const hr = document.querySelector('.ag-hr'); if (!hr) return;
    if (!desk()) {   // telefono: solo una pillola con lo stato; spesa, Ferma e Riaccendi stanno nel foglio che apre
      const [t, c] = phoneState();
      rc(hr, el('button', { class: 'ag-stc', type: 'button', 'aria-haspopup': 'dialog', title: 'Stato e spesa degli agenti', onclick: () => openSheet('stato', statusSheet) },
        el('i', { class: 'ag-stc-d ' + c }), t, ico(IC.down, 14)));
      return;
    }
    const kids = [];
    if (!(A.st && A.st.paused)) { const [t, c] = overall(); kids.push(el('span', { class: 'pill ' + c }, t)); }
    if (A.st) {
      const cap = +A.st.cap_usd || 50, sp = +A.st.spent_usd || 0, p = Math.min(100, sp / cap * 100);
      kids.push(el('div', { class: 'ag-bud', title: 'Spesa degli agenti questo mese (Claude e ricerche web). Al tetto si fermano da soli.' },
        el('span', null, money(sp) + ' di ' + money(cap)), el('i', null, el('b', { style: 'width:' + p.toFixed(1) + '%', class: p >= 90 ? 'hi' : '' }))));
      // due interruttori: tutti i reparti, e l'Operativo (quello che costruisce e mette online)
      const oa = agentOf('operativo');
      kids.push(el('div', { class: 'ag-sws' },
        el('label', { class: 'ag-tog', title: 'Spento: niente giri e niente risposte, si ferma anche l\'Operativo' }, 'Reparti', swEl(!A.st.paused, false, 'Reparti accesi', (e) => setPaused(!e.target.checked, e.target))),
        oa && !oa.closed ? opsSwitch('Operativo') : null));
    }
    rc(hr, kids);
  }
  async function setPaused(p, input) {
    if (p && !(await askOk('Smettono di fare giri e di rispondere finché non li riaccendi. Si spegne anche l\'Operativo e si ferma quello che è in corso. Resta solo l\'Architect, che scrive i piani delle idee pronte.', { title: 'Fermare tutti gli agenti?', ok: 'Ferma tutti', danger: true }))) { if (input) input.checked = true; return; }
    try { const r = await call('pause', { paused: p }); toast(p ? (r && r.stopped ? 'Agenti fermati, anche quelli al lavoro' : 'Agenti fermati') : 'Agenti riaccesi' + (agentOf('operativo') ? ': l\'Operativo resta spento' : '')); } catch (e) { toast(why(e)); }
    await loadState(true); paint();
  }
  function paintBanner() {
    const b = root.querySelector('.ag-banner');
    let msg = null;
    if (!desk()) msg = null;   // sul telefono lo stato (pausa, tetto, non accesi) lo dice la pillola accanto al titolo
    else if (A.off) msg = [el('span', null, el('b', null, 'Gli agenti non sono ancora accesi.'), ' ', A.offWhy || 'Il server è pronto ma non ancora pubblicato: l\'ufficio si accende da solo appena lo è.')];
    else if (A.st && A.st.paused) msg = [el('span', null, el('b', null, 'Agenti in pausa.'), ' Niente giri e niente risposte finché non li riaccendi.'), el('button', { class: 'btn sm primary', type: 'button', onclick: () => setPaused(false) }, 'Riaccendi tutti')];
    else if (A.st && +A.st.spent_usd >= +A.st.cap_usd) msg = [el('span', null, el('b', null, 'Tetto di spesa raggiunto.'), ' Gli agenti ripartono il 1° del mese.')];
    b.hidden = !msg; if (msg) rc(b, msg);
  }
  // i passaggi tra reparti (compito) li gestiscono gli agenti: in "Da vedere" solo quello che riguarda te
  // le proposte legate a una modifica si vedono come modifica (con gli screen), non due volte
  function todoItems() { return ((A.st && A.st.items) || []).filter((i) => i.status === 'aperto' && i.kind !== 'compito' && !(i.kind === 'proposta' && i.change_id && changeOf(i.change_id))); }
  function paintTabs() {
    const t = root.querySelector('.ag-tabs');
    const nTodo = todoItems().filter((i) => i.severity === 'critico' || i.severity === 'attenzione' || i.kind === 'azione' || i.kind === 'proposta').length + mine().length;
    const nUnread = ((A.st && A.st.threads) || []).reduce((s, x) => s + (x.unread || 0), 0);
    rc(t, el('div', { class: 'seg ag-seg', role: 'tablist' }, TABS.filter(([k]) => k !== 'chat' || !desk()).map(([k, l, ls]) => el('button', { type: 'button', role: 'tab', 'aria-pressed': String(A.tab === k), onclick: () => { A.tab = k; A.conv = false; A.from = ''; paint(); } },
      !desk() && ls ? ls : l, k === 'todo' && nTodo ? el('i', { class: 'ag-n' }, nTodo) : null, k === 'chat' && nUnread ? el('i', { class: 'ag-n' }, nUnread) : null))));
    const seg = t.firstChild, cur = seg.querySelector('[aria-pressed="true"]');   // sul telefono le schede scorrono: quella aperta resta in vista
    if (cur && seg.scrollWidth > seg.clientWidth) seg.scrollLeft = cur.offsetLeft - (seg.clientWidth - cur.offsetWidth) / 2;
  }

  // ---------------------------------------------------------------- chat
  const OFFICES = [['yunoly', 'Yunoly'], ['noonframe', 'NoonFrame']];
  // avatar con il pallino di stato
  const avS = (id) => el('span', { class: 'ag-avw' }, id === 'generale' ? el('span', { class: 'ag-av ag-av-g' }, 'G') : av(id),
    id === 'generale' ? null : el('i', { class: 'ag-st', style: '--sc:' + stDot(statusOf(id)) }));
  // una riga sola: negli elenchi cosa fa il reparto (la pausa la dicono il pallino grigio e lo stato in alto), nelle intestazioni lo stato
  function subLine(id, list) {
    if (id === 'generale') return 'Risponde il coordinatore · @nome per chiamare un reparto';
    const d = DEPT[id], a = agentOf(id), s = statusOf(id);
    if (A.off) return d.tag;
    if (s === 'lavora' || s === 'attenzione' || s === 'problema') return (a && a.label) || ST[s][0];
    if (list) return d.tag;
    if (A.st && A.st.paused && a && a.enabled) return 'In pausa';
    if (s === 'spento') return 'Spento';
    return d.tag;
  }
  function threadRows(onPick) {
    const th = Object.fromEntries(((A.st && A.st.threads) || []).map((t) => [t.id, t]));
    const row = (id) => {
      const t = th[id] || {}, l = t.last;
      return el('button', { type: 'button', class: 'ag-tr', role: 'option', 'aria-selected': String(A.thread === id), 'aria-current': String(A.thread === id && (desk() || A.conv)), onclick: () => onPick(id) },
        avS(id),
        el('span', { class: 'ag-tr-t' }, el('b', null, id === 'generale' ? 'Chat generale' : DEPT[id].name),
          el('small', null, l ? (l.author === 'tu' ? 'Tu: ' : '') + plain(l.body).slice(0, 80) : subLine(id, true))),
        el('span', { class: 'ag-tr-r' }, l ? el('small', null, when(l.at)) : null, t.unread ? el('i', { class: 'ag-n' }, t.unread) : null));
    };
    // gruppi (sul telefono diventano riquadri come nelle impostazioni dell'iPhone; sul computer .ag-tg non si vede)
    const out = [el('div', { class: 'ag-tg' }, row('generale'))];
    for (const [o, t] of OFFICES) out.push(el('div', { class: 'ag-th-h' }, ROOM_ICON[o] ? el('img', { src: ROOM_ICON[o], alt: '', width: 16, height: 16 }) : null, t),
      el('div', { class: 'ag-tg' }, DEPTS.filter((d) => d.office === o && usable(d)).map((d) => row(d.id))));
    return out;
  }
  function threadList() { return el('div', { class: 'ag-th' }, threadRows(openThread)); }
  function unreadOthers() { return ((A.st && A.st.threads) || []).reduce((n, t) => n + (t.id !== A.thread ? t.unread || 0 : 0), 0); }
  function setMenu(on) { if (A.menu === on) return; A.menu = on; paintConvHead(); if (on) { const f = root && root.querySelector('.ag-menu .ag-tr[aria-selected="true"]'); if (f) f.focus({ preventScroll: true }); } }
  document.addEventListener('pointerdown', (e) => { if (A.menu && S.view === 'agents' && !e.target.closest('.ag-ch')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (A.menu && e.key === 'Escape') { setMenu(false); const b = root && root.querySelector('.ag-pick'); if (b) b.focus(); } });
  const stDot = (s) => ({ ok: '#22b573', lavora: '#3987e5', attenzione: '#e2a33e', problema: '#e5484d' }[s] || '#9aa0a8');
  function openThread(id) {
    if (!desk()) { if (!(A.tab === 'chat' && A.conv)) A.from = A.tab; A.tab = 'chat'; closeSheet(); }
    A.thread = id; A.conv = true;
    paint();
    if (!A.msgs[id]) refreshThread(id); else markRead(id);
  }
  async function refreshThread(id) {
    if (A.off) return;
    try {
      const r = await call('thread', { thread: id });
      A.msgs[id] = (r && r.messages) || []; A.more[id] = !!(r && r.more);
      const t = ((A.st && A.st.threads) || []).find((x) => x.id === id); if (t) t.unread = 0;
      if (chatShown() && A.thread === id) { paintMsgs(); paintTabs(); paintConvHead(); if (office) office.update(statusMap()); }
    } catch (e) { if (A.thread === id) toast(why(e)); }
  }
  function markRead(id) {
    const t = ((A.st && A.st.threads) || []).find((x) => x.id === id);
    if (t && t.unread) { t.unread = 0; call('read', { thread: id }).catch(() => { /* */ }); paintTabs(); paintConvHead(); if (office) office.update(statusMap()); }
  }
  function paintChat(host) {
    host.className = desk() ? 'ag-side' : 'ag-pane ag-chat' + (A.conv ? ' conv' : ' list');
    // la conversazione resta la stessa (testo scritto e focus non si perdono) finche' non cambi chat
    const fresh = convFor !== A.thread || convHost !== host || !host.querySelector('.ag-conv');
    if (desk()) { if (fresh) rc(host, convShell(A.thread)); }
    else if (fresh) rc(host, threadList(), convShell(A.thread));
    else host.replaceChild(threadList(), host.querySelector('.ag-th'));
    if (fresh) { convFor = A.thread; convHost = host; }
    paintConvHead(); paintMsgs();
  }
  function convShell(id) {
    const ta = el('textarea', { class: 'ag-ta', rows: 1, maxlength: 4000, 'aria-label': 'Messaggio', 'aria-autocomplete': 'list', 'aria-controls': 'ag-atm', 'aria-expanded': 'false',
      placeholder: id === 'generale' ? 'Scrivi a tutti…' : 'Scrivi a ' + (DEPT[id] ? DEPT[id].name : id) + '…' });
    ta.value = A.draft[id] || '';
    const hl = el('div', { class: 'ag-hl', 'aria-hidden': 'true' });
    const pop = el('div', { class: 'ag-atm', id: 'ag-atm', role: 'listbox', 'aria-label': 'Reparti da chiamare', hidden: true });
    const at = { open: false, start: 0, list: [], i: 0 };
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; };
    const paintHl = () => { rc(hl, hlNodes(ta.value)); hl.scrollTop = ta.scrollTop; };
    const close = () => { if (!at.open) return; at.open = false; pop.hidden = true; ta.setAttribute('aria-expanded', 'false'); ta.removeAttribute('aria-activedescendant'); };
    // "@" seguita da lettere subito prima del cursore: si apre l'elenco dei reparti, filtrato mentre scrivi
    const scan = () => {
      const c = ta.selectionStart;
      const m = c === ta.selectionEnd ? /(^|[\s(])@([A-Za-zàèéìòù]*)$/.exec(ta.value.slice(0, c)) : null;
      if (!m) { close(); return; }
      const list = atOptions(id, m[2]);
      if (!list.length) { close(); return; }
      const keep = at.open && at.list[at.i] ? list.findIndex((o) => o.id === at.list[at.i].id) : -1;
      at.start = c - m[2].length - 1; at.list = list; at.i = keep >= 0 ? keep : 0; at.open = true; paintPop();
    };
    const choose = (k) => {
      const o = at.list[k]; if (!o) return;
      const v = ta.value, c = ta.selectionStart, ins = '@' + o.id + ' ';
      ta.value = v.slice(0, at.start) + ins + v.slice(c).replace(/^ +/, '');
      const p = at.start + ins.length; ta.setSelectionRange(p, p);
      A.draft[id] = ta.value; close(); grow(); paintHl(); ta.focus();
    };
    const paintPop = () => {
      rc(pop, el('div', { class: 'ag-atm-h' }, id === 'generale' ? 'Chiama un reparto' : 'Chiama un altro reparto in questa chat'),
        at.list.map((o, k) => el('div', { class: 'ag-atm-i' + (k === at.i ? ' on' : ''), role: 'option', id: 'ag-at-' + o.id, 'aria-selected': String(k === at.i),
          onpointerdown: (e) => { e.preventDefault(); choose(k); },
          onpointermove: () => { if (at.i !== k) { at.i = k; paintPop(); } } },
          o.id === 'tutti' ? el('span', { class: 'ag-avw' }, el('span', { class: 'ag-av ag-av-g' }, '@')) : avS(o.id),
          el('span', { class: 'ag-atm-t' }, el('b', null, o.name, el('small', null, '@' + o.id)), el('small', null, o.sub)),
          o.state ? el('span', { class: 'ag-atm-s' }, o.state) : null)));
      pop.hidden = false; ta.setAttribute('aria-expanded', 'true'); ta.setAttribute('aria-activedescendant', 'ag-at-' + at.list[at.i].id);
      const on = pop.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    ta.addEventListener('input', () => { A.draft[id] = ta.value; grow(); paintHl(); scan(); });
    ta.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (at.open) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at.i = (at.i + (e.key === 'ArrowDown' ? 1 : -1) + at.list.length) % at.list.length; paintPop(); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(at.i); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      }
      if (e.key === 'Enter' && !e.shiftKey && !MOBILE.matches) { e.preventDefault(); send(id, ta); }
    });
    ta.addEventListener('keyup', (e) => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) scan(); });
    ta.addEventListener('click', scan);
    ta.addEventListener('blur', () => setTimeout(close, 120));
    ta.addEventListener('scroll', () => { hl.scrollTop = ta.scrollTop; });
    const atBtn = el('button', { class: 'ag-atb', type: 'button', title: 'Chiama un reparto', 'aria-label': 'Chiama un reparto con la @',
      onpointerdown: (e) => e.preventDefault(),
      onclick: () => { const c = document.activeElement === ta ? ta.selectionStart : ta.value.length, v = ta.value, pre = v.slice(0, c), ins = (pre && !/\s$/.test(pre) ? ' ' : '') + '@';
        ta.value = pre + ins + v.slice(c); ta.focus(); const p = c + ins.length; ta.setSelectionRange(p, p); ta.dispatchEvent(new Event('input')); } }, '@');
    setTimeout(() => { grow(); paintHl(); }, 0);
    return el('div', { class: 'ag-conv' }, el('div', { class: 'ag-ch' }), el('div', { class: 'ag-msgs', 'aria-live': 'polite' }), pop,
      el('form', { class: 'ag-comp', onsubmit: (e) => { e.preventDefault(); close(); send(id, ta); } }, atBtn, el('div', { class: 'ag-tw' }, hl, ta),
        el('button', { class: 'btn primary ag-send', type: 'submit', 'aria-label': 'Invia' }, ico(IC.send, 20), el('span', { class: 'ag-send-l' }, 'Invia'))));
  }
  // reparti per l'elenco della @: quelli che rispondono, filtrati per nome, soprannome o id
  function atOptions(thread, q) {
    const paused = !!(A.st && A.st.paused);
    const list = DEPTS.filter((d) => usable(d) && d.id !== thread).map((d) => {
      const s = statusOf(d.id);
      return { id: d.id, name: d.name, sub: d.tag, state: s === 'spento' ? 'Spento' : paused ? 'In pausa' : s === 'lavora' ? 'Al lavoro' : '',
        keys: [d.id, d.name, d.short, ...Object.keys(AT_ALIAS).filter((k) => AT_ALIAS[k] === d.id)].map(norm) };
    });
    if (thread === 'generale') list.push({ id: 'tutti', name: 'Tutti i reparti', sub: 'Rispondono tutti, in breve', state: '', keys: ['tutti', 'all'] });
    q = norm(q); if (!q) return list;
    const score = (o) => o.keys.some((k) => k.startsWith(q)) ? 0 : o.keys.some((k) => k.split(/\s+/).some((w) => w.startsWith(q))) ? 1 : o.keys.some((k) => k.includes(q)) ? 2 : 9;
    return list.map((o) => [score(o), o]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  // sotto il campo: le @ riconosciute evidenziate nel colore del reparto (il testo vero resta nel campo)
  function hlNodes(v) {
    const out = [], re = /(^|[^\w.@])(@[A-Za-zàèéìòù]+)/g; let i = 0, m;
    while ((m = re.exec(v))) {
      const id = atId(m[2].slice(1)); if (!id) continue;
      const st = m.index + m[1].length; if (st > i) out.push(v.slice(i, st));
      out.push(el('mark', { style: DEPT[id] ? '--dc:' + DEPT[id].color : null }, m[2])); i = st + m[2].length;
    }
    out.push(v.slice(i) + '​');
    return out;
  }
  function paintConvHead() {
    const h = root && root.querySelector('.ag-ch'); if (!h) return;
    const id = A.thread, s = statusOf(id), running = s === 'lavora';
    const title = id === 'generale' ? 'Chat generale' : DEPT[id].name;
    const run = id === 'generale' ? null : el('button', { class: 'btn sm ag-run', type: 'button', disabled: A.off || s === 'spento' || running || !!(A.st && A.st.paused), onclick: () => runNow(id) }, running ? 'Al lavoro…' : 'Fai un giro');
    if (desk()) {   // il nome del reparto e' anche il selettore delle chat
      const others = unreadOthers();
      rc(h, el('button', { class: 'ag-pick', type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': String(!!A.menu), title: 'Cambia chat', onclick: () => setMenu(!A.menu) },
        avS(id), el('span', { class: 'ag-ch-t' }, el('b', null, title, el('i', { class: 'ag-chev', 'aria-hidden': 'true' })), el('small', null, subLine(id))),
        others ? el('i', { class: 'ag-n', title: others + ' da leggere nelle altre chat' }, others) : null),
        run, A.menu ? el('div', { class: 'ag-menu', role: 'listbox', 'aria-label': 'Chat' }, threadRows((x) => { A.menu = false; openThread(x); })) : null);
      return;
    }
    // telefono: freccia indietro, chi e' (toccandolo si aprono i dettagli del reparto, con "Fai un giro adesso")
    const back = el('button', { class: 'ag-back', type: 'button', 'aria-label': 'Indietro', onclick: () => { A.conv = false; A.tab = A.from || 'chat'; A.from = ''; paint(); } }, ico(IC.back, 24));
    const t = el('span', { class: 'ag-ch-t' }, el('b', null, title, id === 'generale' ? null : ico(IC.next, 14)), el('small', null, id === 'generale' ? 'Risponde il coordinatore' : subLine(id)));
    rc(h, back, id === 'generale' ? el('div', { class: 'ag-ch-who' }, avS(id), t)
      : el('button', { class: 'ag-ch-who', type: 'button', 'aria-haspopup': 'dialog', title: 'Dettagli del reparto', onclick: () => deptSheet(id) }, avS(id), t));
  }
  function paintMsgs() {
    const box = root && root.querySelector('.ag-msgs'); if (!box) return;
    const id = A.thread, list = A.msgs[id];
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    const kids = [];
    if (A.off) kids.push(el('div', { class: 'ag-empty' }, 'Quando il server degli agenti è acceso, qui parli con ' + (id === 'generale' ? 'tutti i reparti.' : DEPT[id].name + '.')));
    else if (!list) kids.push(el('div', { class: 'ag-empty' }, 'Carico i messaggi…'));
    else if (!list.length) kids.push(el('div', { class: 'ag-hello' }, id === 'generale' ? el('span', { class: 'ag-av ag-av-g' }, 'G') : av(id),
      el('b', null, id === 'generale' ? 'Chat generale' : DEPT[id].name), el('small', null, id === 'generale' ? 'Risponde il coordinatore. Con la @ chiami un reparto.' : DEPT[id].tag),
      el('div', { class: 'ag-sugg' }, suggestions(id).map((q) => el('button', { class: 'btn sm', type: 'button', onclick: () => { const ta = root.querySelector((desk() ? '.ag-side' : '.ag-pane') + ' .ag-conv .ag-ta'); if (!ta) return; ta.value = q; A.draft[id] = q; send(id, ta); } }, q)))));
    else {
      if (A.more[id]) kids.push(el('button', { class: 'btn sm ghost ag-older', type: 'button', onclick: () => older(id) }, 'Messaggi precedenti'));
      let lastDay = '';
      // messaggi vicini della stessa persona: un solo avatar e un solo orario, in fondo al gruppo
      const same = (a, b) => a && b && a.author === b.author && a.author !== 'sistema' && Math.abs(new Date(b.at) - new Date(a.at)) < 5 * 60e3 && !a.item && !a.change_id && !a.report_id;
      const lc = {}; list.forEach((m) => { if (m.change_id) lc[m.change_id] = m.id; }); lastChange = new Set(Object.values(lc));
      list.forEach((m, i) => {
        const day = new Date(m.at).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });
        const newDay = day !== lastDay;
        if (newDay) { kids.push(el('div', { class: 'ag-day' }, el('span', null, day))); lastDay = day; }
        const prev = list[i - 1], next = list[i + 1];
        const nextDay = next && new Date(next.at).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });
        kids.push(msgEl(m, newDay || !same(prev, m), !next || nextDay !== day || !same(m, next)));
      });
    }
    if (A.sending === id) kids.push(el('div', { class: 'ag-m ag-a ag-typing first last' }, id === 'generale' ? el('span', { class: 'ag-av ag-av-g' }, 'G') : av(id),
      el('div', { class: 'ag-mb' }, el('div', { class: 'ag-mh' }, el('b', null, typingWho(id)), el('small', null, 'sta scrivendo')), el('span', { class: 'ag-dots' }, el('i'), el('i'), el('i')))));
    rc(box, kids);
    if (atBottom || A.sending === id || !box.dataset.done) { box.scrollTop = box.scrollHeight; box.dataset.done = '1'; }
    if (list) markRead(id);
  }
  // chi sta scrivendo: il reparto della chat, piu' quelli chiamati con @ nell'ultimo messaggio
  function typingWho(id) {
    const l = (A.msgs[id] || []).slice(-1)[0], called = l && l.author === 'tu' ? (l.body.match(/(?<![\w.@])@[A-Za-zàèéìòù]+/g) || []).map((w) => atId(w.slice(1))).filter((x) => x && x !== 'tutti' && x !== id && DEPT[x]) : [];
    const names = [...new Set(called)].map((x) => DEPT[x].short);
    if (id === 'generale') return names.length ? names.join(', ') : l && /@(tutti|all)\b/i.test(l.body) ? 'Il team' : 'Coordinatore';
    return [...names, DEPT[id].short].join(', ');
  }
  function msgEl(m, first, last) {
    if (m.author === 'sistema') return el('div', { class: 'ag-sys' }, el('span', null, plain(m.body)), el('small', null, hhmm(m.at)));
    const item = msgCard(m);
    if (m.author === 'tu') return el('div', { class: 'ag-m me' + (first ? ' first' : '') + (last ? ' last' : '') },
      el('div', { class: 'ag-bub' + (m.failed ? ' failed' : '') }, el('div', { class: 'ag-txt' }, md(m.body)), item,
        m.failed ? el('small', { class: 'ag-time' }, 'Non inviato') : last ? el('small', { class: 'ag-time' }, hhmm(m.at)) : null));
    const d = DEPT[m.author];
    return el('div', { class: 'ag-m ag-a' + (first ? ' first' : '') + (last ? ' last' : ''), title: first ? null : hhmm(m.at) },
      first ? av(m.author) : el('span', { class: 'ag-av-sp' }),
      el('div', { class: 'ag-mb' },
        first ? el('div', { class: 'ag-mh' }, d ? el('button', { class: 'ag-mn', type: 'button', style: '--dc:' + d.color, onclick: (e) => atCard(m.author, e.currentTarget) }, who(m.author)) : el('b', null, who(m.author)), el('small', null, hhmm(m.at))) : null,
        el('div', { class: 'ag-txt' }, md(m.body)), item));
  }
  function suggestions(id) {
    return ({
      generale: ['Com\'è andata oggi?', 'C\'è qualcosa che devo decidere io?', '@tutti a che punto siete?'],
      coordinatore: ['Fammi il riassunto della settimana', 'Cosa devo decidere oggi?'],
      legale: ['La privacy copre lo Studio?', 'Posso mandare email di marketing alle agenzie?'],
      sicurezza: ['Ci sono rischi aperti?', 'Quali chiavi scadono presto?'],
      gdpr: ['Siamo in regola con i fornitori?', 'Le pulizie dei dati vecchi funzionano?'],
      segnalazioni: ['Quali segnalazioni sono più urgenti?', 'Ci sono segnalazioni ferme da giorni?'],
      scout: ['Ci sono modelli video nuovi questa settimana?', 'Cosa c\'è di meglio di HappyWan?'],
      integrazione: ['Cosa serve per aggiungere un modello?', 'I margini dei modelli attivi reggono?'],
      marketing: ['Cosa metteresti in primo piano nello Studio?', 'Come presenteresti HappyWan?'],
      analista: ['Dove si fermano i nuovi iscritti?', 'Quali funzioni non usa nessuno?', 'Cosa è peggiorato questo mese?'],
      designer: ['A che punto sono i design?', 'Ti serve qualcosa da me?'],
      operativo: ['Cosa stai costruendo?', 'Cosa è andato online questa settimana?'],
      ricerca: ['Come vanno i test delle domande?', 'Quale domanda proveresti adesso?', 'Cosa dicono i motivi toccati questa settimana?'],
    })[id] || [];
  }
  async function older(id) {
    const list = A.msgs[id] || []; if (!list.length) return;
    try { const r = await call('thread', { thread: id, before: list[0].id }); A.msgs[id] = [...(r.messages || []), ...list]; A.more[id] = !!r.more; paintMsgs(); } catch (e) { toast(why(e)); }
  }
  async function send(id, ta) {
    const text = (ta.value || '').trim();
    if (!text || A.sending) return;
    if (A.off) { toast('Il server degli agenti non è ancora acceso.'); return; }
    const tmp = { id: 'tmp' + Date.now(), author: 'tu', body: text, at: new Date().toISOString() };
    A.msgs[id] = [...(A.msgs[id] || []), tmp]; A.sending = id; A.draft[id] = ''; ta.value = ''; ta.dispatchEvent(new Event('input'));
    paintMsgs(); paintConvHead(); schedule();
    try {
      const r = await call('send', { thread: id, text });
      A.msgs[id] = [...(A.msgs[id] || []).filter((m) => m.id !== tmp.id), ...((r && r.messages) || [])];
      for (const m of (r && r.messages) || []) if (m.author !== 'tu' && office) office.say(id === 'generale' && !DEPT[m.author] ? 'generale' : (DEPT[m.author] ? m.author : id), plain(m.body));
      if (id === 'generale' && office) office.update(Object.assign(statusMap(), { generale: { pulse: true, unread: 0 } }));
    } catch (e) {
      tmp.failed = true; A.draft[id] = text; if (!ta.value) { ta.value = text; ta.dispatchEvent(new Event('input')); }
      toast(why(e));
    }
    A.sending = '';
    await loadState(false);
    const t = ((A.st && A.st.threads) || []).find((x) => x.id === id); if (t && t.last) A.seenM[id] = t.last.id;
    paint(); schedule();
  }
  async function runNow(id) {
    try {
      await call('run', { agent: id });
      toast(DEPT[id].name + ': giro partito');
      const a = agentOf(id); if (a) a.status = 'lavora';
      paint(); schedule();
    } catch (e) { toast(why(e)); }
  }

  // ---------------------------------------------------------------- da vedere
  // noPill: la card sta gia' sotto un titolo che dice cos'e' (Problemi, Proposte...), l'etichetta ripeterebbe la stessa cosa
  function itemCard(i, compact, noPill) {
    const d = DEPT[i.agent] || { name: i.agent, color: 'var(--text3)' };
    const sev = SEV[i.severity] || SEV.info;
    const acts = [];
    if (!compact && i.status === 'aperto') {
      if (i.kind === 'azione' && i.can_undo) acts.push(el('button', { class: 'btn sm bad', type: 'button', onclick: () => itemAct(i, 'undo') }, 'Annulla'));
      acts.push(el('button', { class: 'btn sm', type: 'button', onclick: () => itemAct(i, 'seen') }, i.kind === 'azione' ? 'Ok, visto' : 'Visto'));
      if (i.kind === 'proposta') acts.push(el('button', { class: 'btn sm', type: 'button', onclick: () => itemAct(i, 'reject') }, 'Non farlo'));
      acts.push(el('button', { class: 'btn sm ghost', type: 'button', onclick: () => openThread(i.agent) }, desk() ? 'Chiedi a ' + d.name : 'Chiedi'));
    }
    const body = i.body ? el('details', { class: 'ag-it-d' }, el('summary', null, 'Dettagli'), el('div', { class: 'ag-txt' }, md(i.body))) : null;
    return el('div', { class: 'ag-it' + (compact ? ' compact' : ''), style: '--dc:' + d.color },
      el('div', { class: 'ag-it-top' }, dot(d.color), el('b', null, d.name), noPill ? null : el('span', { class: 'pill ' + sev[1] }, i.kind === 'azione' ? KIND.azione : i.kind === 'controllo' ? sev[0] : (KIND[i.kind] || sev[0])),
        i.to_agent && DEPT[i.to_agent] ? el('small', null, '→ ' + DEPT[i.to_agent].name) : null, el('small', { class: 'ag-it-w' }, when(i.created_at))),
      el('div', { class: 'ag-it-t' }, i.title), compact ? null : body, acts.length ? el('div', { class: 'row ag-it-a' }, acts) : null);
  }
  async function itemAct(i, action) {
    if (action === 'undo' && !(await askOk('Torna tutto com\'era prima.', { title: 'Annullare quello che ha fatto ' + ((DEPT[i.agent] || {}).name || 'l\'agente') + '?', ok: 'Annulla l\'azione', no: 'Lascia così' }))) return;
    try { await call('item', { id: i.id, action }); toast(action === 'undo' ? 'Annullato' : action === 'reject' ? 'Proposta scartata' : 'Segnato come visto'); await loadState(true); paint(); } catch (e) { toast(why(e)); }
  }
  function todoPane() {
    if (A.off) return el('div', { class: 'ag-empty card' }, 'Qui arriveranno le cose da vedere: problemi trovati, azioni fatte dagli agenti (che puoi annullare) e proposte.');
    const it = todoItems(), wait = mine();
    const order = (i) => (i.severity === 'critico' ? 0 : i.kind === 'azione' ? 1 : i.severity === 'attenzione' ? 2 : i.kind === 'proposta' ? 3 : 4);
    if (!it.length && !wait.length) return el('div', { class: 'ag-empty card' }, el('b', null, 'Niente da vedere.'), ' Quando un reparto trova qualcosa o fa un cambio da solo, lo trovi qui.');
    const groups = [['Problemi', (i) => i.severity === 'critico'], ['Fatto dagli agenti', (i) => i.kind === 'azione' && i.severity !== 'critico'], ['Da vedere', (i) => i.severity === 'attenzione' && i.kind !== 'azione'], ['Proposte', (i) => i.kind === 'proposta' && i.severity !== 'critico' && i.severity !== 'attenzione'], ['Altro', (i) => order(i) === 4]];
    return el('div', { class: 'ag-todo' }, wait.length ? el('section', null, el('h3', { class: 'ag-h3' }, 'Modifiche che aspettano te', el('span', { class: 'segn' }, wait.length)), wait.map((c) => waitCard(c))) : null, groups.map(([t, f]) => { const g = it.filter(f); return g.length ? el('section', null, el('h3', { class: 'ag-h3' }, t, el('span', { class: 'segn' }, g.length)), g.map((i) => itemCard(i, false, t !== 'Altro'))) : null; }));
  }

  // ---------------------------------------------------------------- reparti
  function deptPane() {
    // i reparti chiusi escono dall'ufficio e dall'elenco: restano in fondo, per riaprirli
    const shut = DEPTS.filter((d) => closedDept(d.id));
    return el('div', { class: 'ag-deps' }, OFFICES.map(([o, t]) => { const list = DEPTS.filter((d) => d.office === o && !closedDept(d.id)); return list.length ? el('section', { class: 'ag-dg' },
      el('h3', { class: 'ag-h3' }, ROOM_ICON[o] ? el('img', { src: ROOM_ICON[o], alt: '', width: 16, height: 16 }) : null, o === 'yunoly' ? 'Yunoly · sede' : t),
      el('div', { class: 'ag-dlist' }, list.map(deptRow))) : null; }),
      shut.length ? det('shut', 'ag-drop ag-shut', 'Reparti chiusi (' + shut.length + ')', shut.map((d) => el('div', { class: 'ag-shut-r' }, av(d.id), el('b', null, d.name),
        el('button', { class: 'btn sm', type: 'button', disabled: A.off, onclick: () => reopenDept(d.id) }, 'Riapri')))) : null);
  }
  function deptRow(d) {
    const a = agentOf(d.id), s = statusOf(d.id), lr = a && a.last_run;
    if (!d.soon && A.st && !A.off && !a) d = Object.assign({}, d, { soon: true });   // reparto nuovo che il server non conosce ancora: «In arrivo»
    const open = A.openDept === d.id;
    const paused = !!(A.st && A.st.paused);
    // a destra solo quello che conta: al lavoro, da vedere, problema, spento (la pausa la dice l'avviso in alto)
    const chip = d.soon ? ['In arrivo', 'no'] : s === 'lavora' || s === 'attenzione' || s === 'problema' ? [ST[s][0], ST[s][1]] : a && (!a.enabled || (d.id === 'operativo' && !paused && !opsOn())) ? ['Spento', 'no'] : null;
    // sul computer i dettagli si aprono sotto la riga, sul telefono in un foglio che sale dal basso
    const head = el('button', { class: 'ag-dr', type: 'button', 'aria-expanded': desk() ? String(open) : null, 'aria-haspopup': desk() ? null : 'dialog', disabled: !!d.soon,
      onclick: () => { if (!desk()) { deptSheet(d.id); return; } A.openDept = open ? '' : d.id; paint(); } },
      avS(d.id),
      el('span', { class: 'ag-dr-t' }, el('b', null, d.name), el('small', null, d.soon ? d.tag : subLine(d.id, true))),
      a && a.news_unread && a.news_mode ? el('span', { class: 'ag-dr-nw', title: a.news_unread + ' novità da leggere' }, a.news_unread + ' novità') : null,
      chip ? el('span', { class: 'pill ' + chip[1] }, chip[0]) : null,
      d.soon ? null : el('i', { class: 'ag-chev', 'aria-hidden': 'true' }));
    if (!open || d.soon || !desk()) return el('div', { class: 'ag-dc' + (d.soon ? ' soon' : '') }, head);
    const isOps = d.id === 'operativo', onNow = isOps ? opsOn() : !!(a && a.enabled);   // l'Operativo si accende col suo interruttore
    const sw = el('label', { class: 'ag-tog' }, swEl(onNow, A.off || !a || (isOps && paused), 'Reparto acceso', (e) => (isOps ? setOps(e.target.checked, e.target) : setEnabled(d.id, e.target.checked))), onNow ? 'Acceso' : 'Spento');
    const fact = (k, v, cls) => [el('dt', null, k), el('dd', cls ? { class: cls } : null, v)];
    return el('div', { class: 'ag-dc open', style: '--dc:' + d.color }, head,
      el('div', { class: 'ag-dx' },
        el('p', { class: 'ag-dx-r' }, d.role),
        el('div', { class: 'ag-dx-last' }, el('small', null, lr ? 'Ultimo giro ' + when(lr.at) : 'Nessun giro ancora'), lr && lr.summary ? el('p', null, lr.summary) : null),
        el('dl', { class: 'ag-dl' },
          fact('Quando', (a && a.freq) || d.freq || '—'),
          fact('Prossimo giro', !a || !a.enabled ? 'Spento' : paused ? 'In pausa' : nextText(a.next_run_at)),
          fact('Modello', (a && a.model_label) || d.model),
          fact('Speso', a ? money(a.spent_usd) + ' questo mese' : '—'),
          a && a.news_mode ? fact('Novità', a.news_unread ? a.news_unread + ' da leggere' + (a.news_mode === 'run' ? ', entro poche ore' : ', al prossimo giro') : 'Aggiornato su tutto', a.news_unread ? 'ag-nw-un' : 'ag-nw-ok') : null,
          a && a.open_items ? fact('Aperte', a.open_items + (a.open_items === 1 ? ' cosa da vedere' : ' cose da vedere')) : null),
        el('div', { class: 'ag-dx-a' },
          el('button', { class: 'btn sm', type: 'button', disabled: A.off || s === 'spento' || s === 'lavora' || paused, onclick: () => runNow(d.id) }, s === 'lavora' ? 'Al lavoro…' : 'Fai un giro adesso'),
          el('button', { class: 'btn sm ghost', type: 'button', onclick: () => openThread(d.id) }, 'Apri la chat'),
          sw),
        el('div', { class: 'ag-dx-b' },
          a && (a.enabled || s === 'lavora') ? el('button', { class: 'btn sm ghost', type: 'button', disabled: A.off, title: 'Si ferma subito, anche se sta lavorando, e resta spento', onclick: () => stopDept(d.id) }, 'Termina') : null,
          el('button', { class: 'btn sm ghost', type: 'button', disabled: A.off || !a, title: 'Esce dall\'ufficio e dalle chat: lo puoi riaprire', onclick: () => closeDept(d.id) }, 'Chiudi reparto'))));
  }
  async function setEnabled(id, on) {
    try { await call('agent_set', { id, enabled: on }); toast(DEPT[id].name + (on ? ' acceso' : ' spento')); await loadState(true); paint(); } catch (e) { toast(why(e)); paint(); }
  }

  // ---------------------------------------------------------------- modelli nuovi (la catena: scout -> controlli -> integrazione -> vetrina -> attivo)
  function stageOf(c) { return ['legale', 'gdpr', 'sicurezza', 'controlli'].includes(c.stage) ? 'controlli' : c.stage; }
  function modelsPane() {
    if (A.off) return el('div', { class: 'ag-empty card' }, 'Qui vedrai i modelli nuovi trovati dallo scout e a che punto sono: controlli legali, GDPR e sicurezza, integrazione, vetrina nello Studio.');
    const cs = (A.st && A.st.candidates) || [];
    const drop = cs.filter((c) => c.stage === 'scartato');
    const V = (v, k, l) => { const x = v && v[k]; return el('span', { class: 'ag-vd ' + (x ? (x.ok ? 'ok' : 'no') : 'wait'), title: x && x.note ? x.note : '' }, l + (x ? (x.ok ? ' ok' : ' no') : ' …')); };
    const card = (c) => el('div', { class: 'ag-mc' },
      el('div', { class: 'ag-mc-h' }, el('b', null, c.name), el('span', { class: 'pill no' }, ({ video: 'Video', immagine: 'Foto', audio: 'Audio' })[c.kind] || c.kind)),
      el('small', { class: 'muted' }, (c.provider || '') + ' · ' + when(c.found_at)),
      c.summary ? el('p', null, c.summary) : null,
      el('div', { class: 'ag-vds' }, V(c.verdicts, 'legale', 'Legale'), V(c.verdicts, 'gdpr', 'GDPR'), V(c.verdicts, 'sicurezza', 'Sicurezza')),
      c.link && safeUrl(c.link) ? el('a', { class: 'linkish', href: safeUrl(c.link), target: '_blank', rel: 'noopener noreferrer' }, 'Fonte') : null);
    const dropEl = drop.length ? el('details', { class: 'ag-drop' }, el('summary', null, 'Scartati (' + drop.length + ')'), drop.map((c) => el('p', null, el('b', null, c.name), ' · ', (c.verdicts && Object.values(c.verdicts).map((v) => v && v.note).filter(Boolean)[0]) || 'non adatto'))) : null;
    if (!desk()) {   // telefono: in alto i 5 passaggi con quanti modelli ci sono, sotto solo i passaggi con dei modelli
      const gs = STAGES.map(([k, l]) => [l, cs.filter((c) => stageOf(c) === k)]);
      return el('div', { class: 'ag-mods' },
        el('div', { class: 'ag-steps' }, gs.map(([l, g]) => el('div', { class: 'ag-step' + (g.length ? ' on' : '') }, el('b', null, g.length), el('small', null, l)))),
        gs.some(([, g]) => g.length) ? gs.filter(([, g]) => g.length).map(([l, g]) => el('section', { class: 'ag-mg' }, el('h3', { class: 'ag-h3' }, l), g.map(card)))
          : el('div', { class: 'ag-empty card' }, 'Nessun modello nuovo per ora.'),
        dropEl);
    }
    return el('div', null,
      el('div', { class: 'ag-pipe' }, STAGES.map(([k, l]) => { const g = cs.filter((c) => stageOf(c) === k); return el('section', { class: 'ag-col' }, el('h3', { class: 'ag-h3' }, l, el('span', { class: 'segn' }, g.length)), g.length ? g.map(card) : el('p', { class: 'muted ag-col-e' }, '—')); })),
      dropEl);
  }

  // ---------------------------------------------------------------- attivita' e novita'
  const SRC = { database: 'Database', cron: 'Lavori pianificati', modelli: 'Modelli', impostazioni: 'Impostazioni', listino: 'Prezzi e offerte', app: 'App', team: 'Team', rilascio: 'Rilascio', sito: 'Sito', pannello: 'Pannello', agente: 'Agenti', norme: 'Leggi', emanuele: 'Da te', sviluppo: 'Sviluppo' };
  // il modulo resta lo stesso tra un aggiornamento e l'altro, cosi' il testo scritto non si perde
  let newsForm = null;
  function newsFormEl() {
    if (newsForm) return newsForm;
    const t = el('input', { class: 'ag-ta ag-nw-t', type: 'text', maxlength: 160, placeholder: 'Cosa è cambiato? Per esempio "Firmato il DPA con fal"', 'aria-label': 'Novità' });
    const dt = el('textarea', { class: 'ag-ta', rows: 2, maxlength: 2000, placeholder: 'Dettagli, se servono', 'aria-label': 'Dettagli della novità' });
    const btn = el('button', { class: 'btn primary sm ag-nw-go', type: 'submit', 'aria-label': 'Racconta agli agenti' }, ico(IC.send, 18), el('span', { class: 'ag-send-l' }, 'Racconta agli agenti'));
    // sul telefono il campo dei dettagli compare solo mentre scrivi
    const fit = () => newsForm.classList.toggle('open', !!(t.value.trim() || dt.value.trim()) || newsForm.contains(document.activeElement));
    newsForm = el('form', { class: 'ag-nw-f', onsubmit: async (e) => {
      e.preventDefault();
      const title = t.value.trim();
      if (!title || btn.disabled) return;
      btn.disabled = true;
      try { await call('news_add', { title, detail: dt.value.trim() }); t.value = ''; dt.value = ''; t.blur(); dt.blur(); fit(); toast('Novità passata agli agenti'); await loadState(true); paint(); }
      catch (err) { toast(why(err)); } finally { btn.disabled = false; }
    }, onfocusin: () => fit(), onfocusout: () => setTimeout(fit, 150), oninput: () => fit() }, t, dt, el('div', { class: 'row' }, btn));
    newsForm._t = t;
    return newsForm;
  }
  function newsCard() {
    const ns = (A.st && A.st.news) || [];
    if (!A.off) newsFormEl()._t.placeholder = desk() ? 'Cosa è cambiato? Per esempio "Firmato il DPA con fal"' : 'Racconta una novità agli agenti';
    return el('section', { class: 'card ag-nw' },
      el('div', { class: 'ag-nw-h' }, el('h3', { class: 'ag-h3' }, 'Novità della piattaforma', el('span', { class: 'segn' }, ns.length)),
        el('p', { class: 'muted' }, 'Legale e GDPR le leggono entro poche ore: cambiamenti al database, ai modelli, ai prezzi e alle offerte, rilasci dell\'app, modifiche al sito e al pannello, azioni degli agenti e novità di legge. Quello che il sistema non vede, raccontalo qui.')),
      A.off ? null : newsFormEl(),
      ns.length ? el('div', { class: 'ag-nw-l' }, ns.map((n) => {
        const ag = n.agent && DEPT[n.agent];
        const head = el('div', { class: 'ag-nw-r' }, el('small', { class: 'ag-ev-w', title: full(n.at) }, when(n.at)), el('span', { class: 'ag-src' }, SRC[n.source] || n.source),
          el('span', { class: 'ag-nw-ti' }, n.title), ag ? el('small', { class: 'muted' }, ' · ', ag.name) : null);
        return n.detail ? el('details', { class: 'ag-nw-i' }, el('summary', null, head), el('pre', { class: 'ag-nw-d' }, n.detail)) : el('div', { class: 'ag-nw-i' }, head);
      })) : el('p', { class: 'muted ag-col-e' }, A.off ? 'Le novità arriveranno quando il server degli agenti sarà acceso.' : 'Ancora nessuna novità: il sistema le scrive da solo appena qualcosa cambia.'));
  }
  function activityPane() {
    const ev = (A.st && A.st.activity) || [];
    const log = A.off ? el('div', { class: 'ag-empty card' }, 'Qui ci sarà la cronologia: giri dei reparti, passaggi di lavoro e azioni fatte da soli, con quanto sono costati.')
      : !ev.length ? el('div', { class: 'ag-empty card' }, 'Ancora nessuna attività.')
      : el('div', { class: 'card ag-act' }, ev.map((e) => {
        const d = DEPT[e.agent] || { name: e.agent, color: 'var(--text3)' };
        const s = ST[e.status] || null;
        if (!desk()) {   // telefono: chi e cosa in alto, sotto in piccolo ora, esito e costo
          const meta = [el('span', { title: full(e.at) }, when(e.at)), s ? el('span', { class: 'ag-ev-s ' + s[1] }, s[0]) : null, e.cost_usd ? el('span', null, money(e.cost_usd)) : null].filter(Boolean);
          return el('div', { class: 'ag-ev m' }, dot(d.color), el('div', { class: 'ag-ev-b' }, el('div', { class: 'ag-ev-t' }, el('b', null, d.name), ' ', e.text),
            el('small', { class: 'ag-ev-m' }, meta.flatMap((x, k) => k ? [' · ', x] : [x]))));
        }
        return el('div', { class: 'ag-ev' }, el('small', { class: 'ag-ev-w', title: full(e.at) }, when(e.at)), dot(d.color),
          el('div', { class: 'ag-ev-t' }, el('b', null, d.name), ' ', e.text), s ? el('span', { class: 'pill ' + s[1] }, s[0]) : null,
          e.cost_usd ? el('small', { class: 'muted' }, money(e.cost_usd)) : null);
      }));
    return el('div', { class: 'ag-actw' }, newsCard(), el('h3', { class: 'ag-h3' }, 'Cronologia dei reparti'), log);
  }
  // ================================================================ reparti di prodotto (13 dic 2026)
  // La catena: il Data Analyst propone → decidi tu → il Designer progetta → Legale, GDPR e Sicurezza controllano →
  // l'Operativo costruisce, prova e fa gli screen → online. Quello che si vede o si paga aspetta il tuo ok sugli screen.
  const STAGE = { proposta: ['Da decidere', 'new'], design: ['Design', 'queued'], controlli: ['Controlli', 'queued'], costruzione: ['Costruzione', 'queued'], anteprima: ['Da approvare', 'new'], online: ['Online', 'done'], rifiutata: ['Rifiutata', 'no'], annullata: ['Annullata', 'no'] };
  const FLOW = ['proposta', 'design', 'controlli', 'costruzione', 'anteprima', 'online'];
  const AREA = { sito: 'Sito', pannello: 'Pannello', funzioni: 'Server', database: 'Database', app: 'App per computer', altro: 'Altro' };
  const EFFORT = { s: 'Qualche ora', m: 'Un giorno', l: 'Più giorni' };
  const VERD = [['legale', 'Legale'], ['gdpr', 'GDPR'], ['sicurezza', 'Sicurezza']];
  const FAILWHY = { tempo_scaduto: 'Ci ha messo troppo e si è fermata', unione: 'Non sono riuscito a unirla', pull_request: 'Il lavoro arrivato non era quello atteso', prove: 'Le prove non passano', file_vietati: 'Ha toccato file che non può toccare', file_non_attesi: 'Ha toccato file fuori dalla sua area', 'fermata da Emanuele': 'L\'hai fermata tu' };
  const failText = (r) => FAILWHY[r] || (/^github_/.test(r || '') ? 'GitHub non ha risposto' : 'Non è riuscita');
  const DONE = { 'approve:proposta': 'Approvata: passa al Designer', 'approve:anteprima': 'Online', redo: 'Richiesta mandata all\'Operativo', redesign: 'Torna dal Designer', 'reject:proposta': 'Proposta rifiutata', 'reject:anteprima': 'Modifica rifiutata', reject: 'Modifica annullata', retry: 'Riprovo a costruirla', built: 'Segnata come online', undo: 'La sto annullando: ci vuole qualche minuto' };
  const DEV = { telefono: 'Telefono', computer: 'Computer' };
  const prod = () => (!A.off && A.st && A.st.product) || null;
  const changes = () => (prod() && prod().changes) || [];
  const changeOf = (id) => changes().find((c) => c.id === id) || null;
  const mine = () => changes().filter((c) => c.waiting === 'tu');
  const opsOn = () => { const a = agentOf('operativo'); return !!(A.st && A.st.ops_on && a && a.enabled && !a.closed); };
  const swEl = (checked, disabled, label, onchange) => el('span', { class: 'ag-sw' }, el('input', { type: 'checkbox', 'aria-label': label, checked: !!checked, disabled: !!disabled, onchange }), el('span'));
  // un <details> che resta aperto o chiuso tra un aggiornamento e l'altro
  const det = (key, cls, summary, kids) => el('details', { class: cls, open: !!A.open[key], ontoggle: (e) => { A.open[key] = e.currentTarget.open; } }, el('summary', null, summary), kids);

  // ---------------------------------------------------------------- interruttore dell'Operativo, Termina e Chiudi reparto
  function opsSwitch(text) {
    const a = agentOf('operativo'), paused = !!(A.st && A.st.paused);
    return el('label', { class: 'ag-tog', title: paused ? 'Riaccendi prima i reparti' : 'Acceso: costruisce da solo le modifiche che hanno passato i controlli' }, text || null,
      swEl(opsOn(), A.off || !a || a.closed || paused, 'Operativo acceso', (e) => setOps(e.target.checked, e.target)));
  }
  async function setOps(on, input) {
    if (on && !(await askOk('Costruisce le modifiche che hanno passato i controlli. Quello che si vede o si paga aspetta il tuo ok sugli screen, il resto va online da solo e lo puoi annullare.', { title: 'Accendere l\'Operativo?', ok: 'Accendi' }))) { if (input) input.checked = false; return; }
    try { await call('ops', { on }); toast(on ? 'Operativo acceso' : 'Operativo spento'); } catch (e) { toast(why(e)); }
    await loadState(true); paint();
  }
  async function stopDept(id) {
    const d = DEPT[id];
    if (!(await askOk('Si ferma subito, anche se sta lavorando, e resta spento finché non lo riaccendi.', { title: 'Terminare ' + d.name + '?', ok: 'Termina', danger: true }))) return;
    try { const r = await call('agent_stop', { id }); toast(d.name + (r && r.stopped ? ': fermato mentre lavorava' : ': terminato')); } catch (e) { toast(why(e)); }
    await loadState(true); paint();
  }
  async function closeDept(id) {
    const d = DEPT[id];
    if (!(await askOk('Si ferma ed esce dall\'ufficio e dalle chat. Messaggi e lavori restano, e lo puoi riaprire quando vuoi.', { title: 'Chiudere il reparto ' + d.name + '?', ok: 'Chiudi reparto', danger: true }))) return;
    try { await call('agent_close', { id }); toast(d.name + ': reparto chiuso'); A.openDept = ''; closeSheet(); } catch (e) { toast(why(e)); }
    await loadState(true); paint();
  }
  async function reopenDept(id) {
    try { await call('agent_close', { id, closed: false }); toast(DEPT[id].name + ' riaperto: è spento, accendilo quando vuoi'); } catch (e) { toast(why(e)); }
    await loadState(true); paint();
  }

  // ---------------------------------------------------------------- scheda Lavori
  function opsBar() {
    const a = agentOf('operativo'), p = prod(); if (!a || !p) return null;
    const paused = !!(A.st && A.st.paused), on = opsOn(), b = p.ops && p.ops.building ? changeOf(p.ops.building) : null;
    const q = changes().filter((c) => c.stage === 'costruzione' && c.auto && c.build.status !== 'avviata' && c.build.status !== 'fallita').length;
    const qt = q === 1 ? '1 modifica in coda' : q + ' modifiche in coda';
    const line = a.closed ? 'Reparto chiuso: si riapre da Reparti' : paused ? 'Fermo con tutti i reparti' : b ? 'Sta costruendo: ' + b.title
      : on && p.ops && !p.ops.connected ? 'Acceso, ma manca il collegamento a GitHub' : on ? (q ? qt : 'Acceso: costruisce quello che passa i controlli') : q ? 'Spento · ' + qt : 'Spento: non costruisce niente';
    return el('div', { class: 'ag-ops card' }, avS('operativo'), el('div', { class: 'ag-ops-t' }, el('b', null, 'Operativo'), el('small', null, line)), opsSwitch());
  }
  function waitCard(c, from) {
    const st = STAGE[c.stage] || [c.stage, 'no'], busy = !!A.busy, open = () => openChange(c.id, from);
    const acts = c.stage === 'proposta' ? [
      el('button', { class: 'btn sm primary', type: 'button', disabled: busy, onclick: () => changeAct(c.id, 'approve') }, 'Approva'),
      el('button', { class: 'btn sm', type: 'button', disabled: busy, onclick: () => changeAct(c.id, 'reject') }, 'Rifiuta'),
      el('button', { class: 'btn sm ghost', type: 'button', onclick: open }, 'Dettagli')]
      : [el('button', { class: 'btn sm' + (c.waiting === 'tu' ? ' primary' : ''), type: 'button', onclick: open }, c.stage === 'anteprima' ? (c.shots ? 'Guarda gli screen' : 'Guarda') : 'Apri')];
    return el('div', { class: 'ag-it ag-cw' },
      el('div', { class: 'ag-it-top' }, el('span', { class: 'pill ' + st[1] }, st[0]), el('small', null, AREA[c.area] || c.area), c.stage === 'proposta' && c.visible ? el('small', null, '· si vede o si paga') : null, el('small', { class: 'ag-it-w' }, when(c.updated_at))),
      el('button', { class: 'ag-cw-t', type: 'button', onclick: open }, c.title),
      el('p', { class: 'ag-cw-p' }, c.stage === 'proposta' ? plain(c.proposal).slice(0, 200) : c.waiting_text),
      el('div', { class: 'row ag-it-a' }, acts));
  }
  function changeRow(c) {
    const st = STAGE[c.stage] || [c.stage, 'no'];
    return el('button', { class: 'ag-cr', type: 'button', onclick: () => openChange(c.id) },
      el('span', { class: 'ag-cr-t' }, el('b', null, c.title), el('small', null, [AREA[c.area] || c.area, c.stage === 'online' && c.build.merged_at ? when(c.build.merged_at) : c.waiting_text].filter(Boolean).join(' · '))),
      c.stage === 'online' && c.result ? el('span', { class: 'pill ' + (c.result_ok ? 'done' : 'bad') }, c.result_ok ? 'Ha funzionato' : 'Non ha funzionato') : el('span', { class: 'pill ' + st[1] }, st[0]),
      ico(IC.next, 16));
  }
  function reportRow(r) {
    return el('button', { class: 'ag-cr', type: 'button', onclick: () => openReport(r.id) },
      el('span', { class: 'ag-cr-t' }, el('b', null, r.title), el('small', null, [r.period, when(r.created_at)].filter(Boolean).join(' · '))),
      r.open ? el('span', { class: 'pill new' }, r.open + ' da decidere') : r.proposals ? el('span', { class: 'pill no' }, r.proposals === 1 ? '1 proposta' : r.proposals + ' proposte') : null,
      ico(IC.next, 16));
  }
  function lavoriPane() {
    if (A.off) return el('div', { class: 'ag-empty card' }, 'Qui vedrai le modifiche proposte dal Data Analyst e a che punto sono: design, controlli, costruzione, online.');
    const p = prod();
    if (!p) return el('div', { class: 'ag-empty card' }, el('b', null, 'I reparti di prodotto non sono ancora accesi.'), ' Data Analyst, Designer e Operativo arrivano con il prossimo aggiornamento del server.');
    const all = p.changes || [], wait = mine(), reps = p.reports || [];
    const live = all.filter((c) => c.waiting !== 'tu' && ['design', 'controlli', 'costruzione'].includes(c.stage));
    const on = all.filter((c) => c.stage === 'online').sort((a, b) => String(b.build.merged_at || b.decided_at || b.updated_at).localeCompare(String(a.build.merged_at || a.decided_at || a.updated_at)));
    const gone = all.filter((c) => c.stage === 'rifiutata' || c.stage === 'annullata');
    const h3 = (t, n) => el('h3', { class: 'ag-h3' }, t, n ? el('span', { class: 'segn' }, n) : null);
    const an = agentOf('analista');
    return el('div', { class: 'ag-lav' },
      opsBar(),
      wait.length ? el('section', null, h3('Aspettano te', wait.length), wait.map((c) => waitCard(c))) : null,
      all.length ? el('div', { class: 'ag-flow', role: 'list', 'aria-label': 'A che punto sono le modifiche' }, FLOW.map((k) => { const n = all.filter((c) => c.stage === k).length; return el('div', { class: 'ag-fs' + (n ? ' on' : ''), role: 'listitem' }, el('b', null, n), el('small', null, STAGE[k][0])); })) : null,
      live.length ? el('section', null, h3('In lavorazione', live.length), el('div', { class: 'ag-cl' }, live.map(changeRow))) : null,
      on.length ? el('section', null, h3('Online', on.length), el('div', { class: 'ag-cl' }, on.slice(0, 6).map(changeRow)),
        on.length > 6 ? det('lav-on', 'ag-drop', 'Le altre ' + (on.length - 6), el('div', { class: 'ag-cl' }, on.slice(6).map(changeRow))) : null) : null,
      !all.length && !reps.length ? el('div', { class: 'ag-empty card' }, el('b', null, 'Ancora nessuna proposta.'), ' ',
        !an || an.closed ? 'Il Data Analyst è chiuso.' : A.st.paused || !an.enabled ? 'Il Data Analyst è spento: il report arriva quando lo accendi.' : 'Il Data Analyst manda il report della settimana: ' + nextText(an.next_run_at).toLowerCase() + '.') : null,
      reps.length ? el('section', null, h3('Report del Data Analyst', reps.length), el('div', { class: 'ag-cl' }, reps.map(reportRow))) : null,
      gone.length ? det('lav-gone', 'ag-drop', 'Rifiutate e annullate (' + gone.length + ')', el('div', { class: 'ag-cl' }, gone.map(changeRow))) : null);
  }

  // ---------------------------------------------------------------- finestra (computer: al centro; telefono: sale dal basso, come le altre del pannello)
  // Si ridisegna solo quando cambia la "firma" dei dati: l'anteprima e quello che stai scrivendo non si azzerano a ogni aggiornamento.
  let winEl = null, lbEl = null;
  function openWin(build) {
    closeCard(); closeWin(true);
    const box = el('div', { class: 'modal ag-win', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
    const bg = el('div', { class: 'modal-bg ag-winbg' }, box);
    bg.addEventListener('pointerdown', (e) => { bg._down = e.target === bg; });
    bg.addEventListener('click', (e) => { if (e.target === bg && bg._down) closeWin(); });
    winEl = bg; bg._build = build; bg._box = box; bg._sig = null; bg._prev = document.activeElement;
    document.body.append(bg); fillWin(true);
    box.focus({ preventScroll: true });
  }
  function fillWin(force) {
    if (!winEl) return;
    const v = winEl._build();
    if (!force && v.sig === winEl._sig) return;
    winEl._sig = v.sig;
    const box = winEl._box, top = box.scrollTop, act = document.activeElement, keep = act && box.contains(act) && act.getAttribute('data-k');
    rc(box, v.head, el('div', { class: 'ag-wb' }, v.body), v.foot && v.foot.filter(Boolean).length ? el('div', { class: 'row ag-wf' }, v.foot) : null);
    box.setAttribute('aria-label', v.label || 'Dettagli'); box.scrollTop = top;
    if (keep) { const n = box.querySelector('[data-k="' + keep + '"]'); if (n) n.focus({ preventScroll: true }); }
  }
  function closeWin(swap) {
    if (!winEl) return;
    const w = winEl; winEl = null; w.remove();
    if (swap) return;
    A.win = null;
    try { if (w._prev && w._prev.isConnected) w._prev.focus({ preventScroll: true }); } catch (e) { /* */ }
  }
  function winHead(title, meta, back) {
    return el('div', { class: 'ag-wh' },
      el('div', { class: 'ag-wh-t' }, back || null, el('h2', null, title), meta && meta.filter(Boolean).length ? el('div', { class: 'ag-wh-m' }, meta) : null),
      el('button', { class: 'btn', type: 'button', 'aria-label': 'Chiudi', onclick: () => closeWin() }, 'Chiudi'));
  }
  // screen a tutto schermo: frecce per passare dall'uno all'altro, Esc o un tocco fuori per chiudere
  function shotBox(shots, i) {
    closeLb();
    const img = el('img', { alt: '', referrerpolicy: 'no-referrer' }), cap = el('span', { class: 'ag-lb-c' });
    const set = (k) => { i = (k + shots.length) % shots.length; const h = shots[i]; img.src = h.url; img.alt = h.label; cap.textContent = [h.label, DEV[h.device] || 'Computer', shots.length > 1 ? (i + 1) + ' di ' + shots.length : ''].filter(Boolean).join(' · '); };
    lbEl = el('div', { class: 'ag-lb', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Screen', tabindex: '-1', onclick: (e) => { if (!e.target.closest('button')) closeLb(); } }, img, cap,
      shots.length > 1 ? el('button', { class: 'ag-lb-n prev', type: 'button', 'aria-label': 'Screen precedente', onclick: () => set(i - 1) }, ico(IC.back, 24)) : null,
      shots.length > 1 ? el('button', { class: 'ag-lb-n next', type: 'button', 'aria-label': 'Screen successivo', onclick: () => set(i + 1) }, ico(IC.next, 24)) : null,
      el('button', { class: 'ag-lb-x', type: 'button', 'aria-label': 'Chiudi', onclick: () => closeLb() }, ico('M6 6l12 12M18 6L6 18', 22)));
    lbEl._step = (dlt) => set(i + dlt);
    set(i); document.body.append(lbEl); lbEl.focus({ preventScroll: true });
  }
  function closeLb() { if (lbEl) { lbEl.remove(); lbEl = null; } }
  document.addEventListener('keydown', (e) => {
    if (lbEl) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeLb(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); lbEl._step(e.key === 'ArrowRight' ? 1 : -1); }
      return;
    }
    if (winEl && e.key === 'Escape' && !document.querySelector('.modal.ask, .sel-pop')) { e.stopPropagation(); closeWin(); }
  }, true);

  // ---------------------------------------------------------------- screen e anteprima del Designer
  // gli screen sono link firmati del nostro Supabase (un'ora): si mostrano solo quelli
  const okShot = (u) => { try { return u && new URL(u).origin === SB_URL ? u : ''; } catch (e) { return ''; } };
  const shotsOf = (d) => (d && Array.isArray(d.shots) ? d.shots.filter((h) => h && okShot(h.url)) : []);
  const shotBtn = (shots, h) => el('button', { type: 'button', class: 'ag-shot', title: 'Ingrandisci: ' + h.label, onclick: () => shotBox(shots, shots.indexOf(h)) },
    el('img', { src: h.url, alt: h.label + ' (' + (DEV[h.device] || 'Computer') + ')', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }), el('span', null, h.label));
  function shotGallery(shots) {
    const groups = ['telefono', 'computer'].map((dv) => [dv, shots.filter((h) => (h.device === 'telefono' ? 'telefono' : 'computer') === dv)]).filter((g) => g[1].length);
    return el('div', { class: 'ag-shots' }, groups.map(([dv, g]) => el('div', { class: 'ag-shg' }, el('small', null, DEV[dv]), el('div', { class: 'ag-shr ' + dv }, g.map((h) => shotBtn(shots, h))))));
  }
  // l'anteprima e' una pagina scritta dal Designer: sta in un riquadro chiuso (niente script, niente rete, niente link che escono)
  function mockBox(id, html, stale) {
    const dev = A.dev[id] || (desk() ? 'pc' : 'tel'), vw = dev === 'tel' ? 390 : 1280, vh = dev === 'tel' ? 760 : 800;
    const f = el('iframe', { class: 'ag-mk-f', sandbox: '', title: 'Anteprima del Designer', referrerpolicy: 'no-referrer', tabindex: '-1' });
    f.srcdoc = String(html); f.style.width = vw + 'px'; f.style.height = vh + 'px';
    const stage = el('div', { class: 'ag-mk-s ' + dev }, f);
    const fit = () => { const w = stage.clientWidth; if (!w) return; const k = Math.min(1, w / vw); f.style.transform = 'scale(' + k + ')'; stage.style.height = Math.round(vh * k) + 'px'; };
    if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); else setTimeout(fit, 0);
    return [el('div', { class: 'ag-mk-h' },
      el('div', { class: 'seg' }, [['tel', 'Telefono'], ['pc', 'Computer']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': String(dev === k), onclick: () => { A.dev[id] = k; fillWin(); } }, l))),
      el('small', { class: 'muted' }, stale ? 'Della versione precedente' : 'Un disegno del Designer, non la pagina vera')), stage];
  }

  // ---------------------------------------------------------------- finestra di una modifica
  function openChange(id, from, note) {
    A.win = { k: 'chg', id, from: from || null };
    openWin(() => changeView(id));
    loadChange(id);
    if (note) focusNote();
  }
  function focusNote() { const n = winEl && winEl._box.querySelector('[data-k="note"]'); if (n) { n.focus(); n.scrollIntoView({ block: 'center' }); } }
  // i testi lunghi, la specifica e gli screen arrivano a parte; si rileggono quando la modifica cambia o i link stanno per scadere
  async function loadChange(id, force) {
    const c = changeOf(id), have = A.chg[id] || (A.chg[id] = {});
    if (have.loading) return;
    if (!force) {
      if (have.err && Date.now() - have.errAt < 30e3) return;
      if (have.data && Date.now() - have.at < 40 * 60e3 && !(c && new Date(c.updated_at) > new Date(have.upd))) return;
    }
    have.loading = true;
    try { const r = await call('change_get', { id }); A.chg[id] = { data: r.change, upd: r.change.updated_at, at: Date.now() }; }
    catch (e) { have.loading = false; have.err = why(e); have.errAt = Date.now(); }
    fillWin(); if (chatShown() && root) paintMsgs();
  }
  function noteField(id, label, hint) {
    const ta = el('textarea', { rows: 2, maxlength: 2000, 'data-k': 'note', placeholder: hint });
    ta.value = A.note[id] || '';
    ta.addEventListener('input', () => { A.note[id] = ta.value; });
    return el('label', { class: 'ag-wn' }, el('span', null, label), ta);
  }
  function changeView(id) {
    const c = changeOf(id), ch = A.chg[id] || {}, d = ch.data || null, s = c || d;
    if (!s) return { sig: 'none:' + (ch.err || ''), label: 'Modifica', head: winHead('Modifica', null), body: [el('div', { class: 'ag-empty' }, ch.err || 'Carico…')], foot: null };
    const x = d || c, st = STAGE[s.stage] || [s.stage, 'no'], b = s.build || {}, busy = !!A.busy, from = A.win && A.win.from;
    const sec = (t, kids, cls) => el('section', { class: 'ag-ws' + (cls ? ' ' + cls : '') }, t ? el('h3', { class: 'ag-h3' }, t) : null, kids);
    const txt = (t) => el('div', { class: 'ag-txt' }, md(t));
    const note = (t) => el('p', { class: 'ag-wnote' }, t);
    const body = [];
    if (ch.err && !d) body.push(el('p', { class: 'err' }, ch.err));
    if (s.result) body.push(sec('Com\'è andata', [el('span', { class: 'pill ' + (s.result_ok ? 'done' : 'bad') }, s.result_ok ? 'Ha funzionato' : 'Non ha funzionato'), txt(s.result)], 'ag-res'));
    const shots = shotsOf(d);
    if (shots.length) body.push(sec('Screen', shotGallery(shots)));
    else if (s.shots && !d) body.push(sec('Screen', el('p', { class: 'muted' }, 'Carico gli screen…')));
    if (d && d.mockup) body.push(sec('Anteprima', mockBox(id, d.mockup, s.stage === 'design' && !d.mockup_fresh)));
    body.push(sec('Il problema', txt(x.problem)), sec('La proposta', txt(x.proposal)), x.metric ? sec('Come si misura', txt(x.metric)) : null);
    if (s.note) body.push(sec('La tua nota', txt(s.note)));
    const vs = s.verdicts || {};
    if (Object.keys(vs).length || s.stage === 'controlli') body.push(sec('Controlli', el('div', { class: 'ag-vl' }, VERD.map(([k, l]) => {
      const v = vs[k];
      return el('div', { class: 'ag-vr' }, el('span', { class: 'ag-vd ' + (v ? (v.ok ? 'ok' : 'no') : 'wait') }, l + (v ? (v.ok ? ' ok' : ' no') : ' …')),
        v ? el('div', { class: 'ag-vr-t' }, v.note ? el('p', null, v.note) : null, v.conditions ? el('p', null, el('b', null, 'A patto che '), String(v.conditions)) : null) : el('div', { class: 'ag-vr-t muted' }, 'In attesa'));
    }))));
    if (b.status || b.merged_at || b.manual) {
      const rows = [], fact = (k, v) => rows.push(el('dt', null, k), el('dd', null, v));
      if (b.status === 'fallita') fact('Esito', failText(b.reason));
      if (b.tests) fact('Prove', b.tests.ok ? 'Passano' : 'Non passano');
      if (b.files) fact('File toccati', b.files + (b.lines != null ? ' · ' + b.lines + ' righe' : ''));
      if (b.tries > 1) fact('Tentativi', String(b.tries));
      if (b.cost_usd != null) fact('Costo', money(b.cost_usd));
      if (b.merged_at) fact('Online', when(b.merged_at));
      if (b.manual) fact('Costruita', 'A mano, con te');
      const pr = b.pr_url && safeUrl(b.pr_url);
      body.push(sec('Costruzione', [b.summary ? txt(b.summary) : null, rows.length ? el('dl', { class: 'ag-dl' }, rows) : null,
        b.tests && b.tests.summary ? det('tests:' + id, 'ag-it-d', 'Cosa è stato provato', el('div', { class: 'ag-txt' }, md(b.tests.summary))) : null,
        d && d.files_list && d.files_list.length ? det('files:' + id, 'ag-it-d', 'File toccati', el('ul', { class: 'ag-fl' }, d.files_list.map((f) => el('li', null, f)))) : null,
        pr ? el('a', { class: 'linkish', href: pr, target: '_blank', rel: 'noopener noreferrer' }, 'Apri il codice su GitHub') : null]));
    }
    if (d && d.design) body.push(det('spec:' + id, 'ag-it-d ag-spec', 'Specifica del Designer' + (s.stage === 'design' && !d.design_fresh ? ' (versione precedente)' : ''), el('div', { class: 'ag-txt' }, md(d.design))));
    const rep = s.report_id && !(from && from.k === 'rep') ? ((prod() && prod().reports) || []).find((r) => r.id === s.report_id) : null;
    if (rep) body.push(el('button', { class: 'linkish ag-wlink', type: 'button', onclick: () => openReport(rep.id) }, 'Nasce dal report: ' + rep.title));
    // cosa puoi fare, fase per fase
    const B = (label, action, cls) => el('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', disabled: busy || A.off, onclick: () => changeAct(id, action) }, label);
    let foot = null;
    if (s.stage === 'proposta') {
      if (s.visible) body.push(note('Si vede o si paga: prima di andare online ti arrivano gli screen da approvare.'));
      else if (s.auto) body.push(el('label', { class: 'ag-chk' }, el('input', { type: 'checkbox', 'data-k': 'ask', checked: !!A.ask[id], onchange: (e) => { A.ask[id] = e.target.checked; } }), el('span', null, 'Voglio vedere gli screen prima che vada online', el('small', null, 'Senza la spunta va online da sola dopo prove e controlli, e la puoi annullare.'))));
      else body.push(note((AREA[s.area] || 'Questa parte') + ' non va online da sola: dopo design e controlli si costruisce con te.'));
      body.push(noteField(id, 'Una nota per il Designer, se vuoi', 'Per esempio: tienila semplice, poche scritte'));
      foot = [B('Rifiuta', 'reject', 'sp'), B('Approva', 'approve', 'primary')];
    } else if (s.stage === 'anteprima') {
      body.push(noteField(id, 'Vuoi cambiare qualcosa?', 'Scrivi cosa cambieresti'),
        el('button', { class: 'linkish ag-wlink', type: 'button', disabled: busy, onclick: () => changeAct(id, 'redesign') }, 'Oppure falla riprogettare dal Designer'));
      foot = [B('Rifiuta', 'reject', 'sp'), B('Chiedi una modifica', 'redo'), B('Approva e metti online', 'approve', 'primary')];
    } else if (s.stage === 'design' || s.stage === 'controlli') {
      body.push(noteField(id, 'Vuoi cambiare il design?', 'Scrivi le indicazioni per il Designer'));
      foot = [B('Annulla la modifica', 'reject', 'sp'), B('Rifai il design', 'redesign')];
    } else if (s.stage === 'costruzione') {
      foot = [B('Annulla la modifica', 'reject', 'sp'), !s.auto ? B('Segna come online', 'built', 'primary') : b.status === 'fallita' ? B('Riprova', 'retry', 'primary') : null];
    } else if (s.stage === 'online') {
      if (b.undo === 'avviata') body.push(note('La sto annullando: ci vuole qualche minuto.'));
      else if (b.undo === 'fallita') body.push(note('L\'annullamento non è riuscito: riprova o chiedi all\'Operativo.'));
      if (b.can_undo) foot = [B('Annulla questa modifica', 'undo', 'sp')];
    }
    const back = from && from.k === 'rep' ? el('button', { class: 'linkish ag-wback', type: 'button', onclick: () => openReport(from.id) }, ico(IC.back, 14), 'Report') : null;
    const meta = [el('span', { class: 'pill ' + st[1] }, st[0]), el('span', null, AREA[s.area] || s.area), EFFORT[s.effort] ? el('span', null, EFFORT[s.effort]) : null,
      s.waiting_text && s.waiting_text !== st[0] && !['rifiutata', 'annullata'].includes(s.stage) ? el('b', null, s.waiting_text) : null];
    return { label: s.title, head: winHead(s.title, meta, back), body, foot,
      sig: JSON.stringify([id, s.stage, s.updated_at, s.waiting_text, b.status, b.undo, !!d, d && d.updated_at, d && d.at, ch.err || '', busy, A.off, A.dev[id] || '', desk(), !!rep]) };
  }
  async function changeAct(id, action) {
    const c = changeOf(id); if (!c || A.busy) return;
    const note = (A.note[id] || '').trim(), stage = c.stage;
    if ((action === 'redo' || action === 'redesign') && !note) {
      toast('Scrivi prima cosa cambieresti.');
      if (!(winEl && A.win && A.win.k === 'chg' && A.win.id === id)) openChange(id, null, true); else focusNote();
      return;
    }
    if (action === 'approve' && stage === 'anteprima' && !(await askOk('Va online subito. Se serve, dopo la annulli dalla sua scheda.', { title: 'Mettere online «' + c.title + '»?', ok: 'Metti online' }))) return;
    if (action === 'reject' && !(await askOk(stage === 'proposta' ? 'Resta tra le rifiutate, non parte nessun lavoro.' : 'Si ferma qui: quello che era stato preparato viene scartato.',
      { title: stage === 'proposta' || stage === 'anteprima' ? 'Rifiutare «' + c.title + '»?' : 'Annullare «' + c.title + '»?', ok: stage === 'proposta' || stage === 'anteprima' ? 'Rifiuta' : 'Annulla la modifica', no: 'Lascia così', danger: true }))) return;
    if (action === 'undo' && !(await askOk('Torna tutto com\'era prima di questa modifica.', { title: 'Annullare «' + c.title + '»?', ok: 'Annulla la modifica', no: 'Lascia così', danger: true }))) return;
    if (action === 'built' && !(await askOk('Segnala solo dopo averla pubblicata davvero.', { title: 'È online?', ok: 'Sì, è online' }))) return;
    A.busy = 'chg:' + id; fillWin(); if (root) paint();
    try {
      await call('change', { id, action, note: note || undefined, ask: action === 'approve' && stage === 'proposta' ? !!A.ask[id] : undefined });
      A.note[id] = ''; toast(DONE[action + ':' + stage] || DONE[action] || 'Fatto');
    } catch (e) { toast(why(e)); }
    A.busy = '';
    await loadState(true); loadChange(id, true); paint();
  }

  // ---------------------------------------------------------------- finestra di un report del Data Analyst
  function openReport(id) { A.win = { k: 'rep', id }; openWin(() => reportView(id)); loadReport(id); }
  async function loadReport(id) {
    const have = A.rep[id] || (A.rep[id] = {});
    if (have.loading || have.data) return;
    have.loading = true; have.err = '';
    try { const r = await call('report_get', { id }); A.rep[id] = { data: r }; } catch (e) { have.loading = false; have.err = why(e); }
    fillWin();
  }
  function reportView(id) {
    const row = ((prod() && prod().reports) || []).find((r) => r.id === id), rp = A.rep[id] || {}, d = rp.data || null, r = (d && d.report) || row;
    const live = changes().filter((c) => c.report_id === id), props = live.length ? live : (d && d.changes) || [];
    const body = [];
    if (!d) body.push(rp.err ? el('p', { class: 'err' }, rp.err) : el('div', { class: 'ag-empty' }, 'Carico il report…'));
    else {
      body.push(el('div', { class: 'ag-txt ag-rep-t' }, md(d.report.body)));
      const charts = (d.report.charts || []).map((c, i) => chartCard(c, 'r' + id + ':' + i)).filter(Boolean);
      if (charts.length) body.push(el('div', { class: 'ag-charts' }, charts));
    }
    if (props.length) body.push(el('section', { class: 'ag-ws' }, el('h3', { class: 'ag-h3' }, 'Proposte', el('span', { class: 'segn' }, props.length)), props.map((c) => waitCard(c, { k: 'rep', id }))));
    const meta = r ? [el('span', null, 'Data Analyst'), r.period ? el('span', null, r.period) : null, el('span', null, when(r.created_at))] : null;
    return { label: r ? r.title : 'Report', head: winHead(r ? r.title : 'Report', meta), body, foot: null,
      sig: JSON.stringify([id, !!d, rp.err || '', props.map((c) => [c.id, c.stage, c.updated_at]), !!A.busy, desk(), A.coh]) };
  }

  // ---------------------------------------------------------------- grafici dei report (SVG): un asse solo, legenda con 2 o più serie, valori sempre anche in tabella
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const nfmt = (v, unit) => !isNum(v) ? '—' : v.toLocaleString('it-IT', { maximumFractionDigits: unit === '%' || !Number.isInteger(v) ? 1 : 0 }) + (unit === '%' ? '%' : '');
  // i nomi dei passi arrivano come li conta il server (app:job.export, sito:tab:pw_view, torna_dopo_7_giorni): qui diventano parole
  const STEP = { clip_web: 'Clip dal web partite', clip_web_riuscita: 'Clip dal web riuscite', gen: 'Generazioni partite', gen_riuscita: 'Generazioni riuscite', acquisto: 'Primo acquisto', abbonamento: 'Abbonamento', torna_dopo_7_giorni: 'Torna dopo 7 giorni', 'ai.clips': 'Clip cercate con l\'AI' };
  const SITE_STEP = { pw_view: 'Paywall visto', pw_trial_click: 'Tocco su Prova Starter', pw_trial_paid: 'Starter pagato dal paywall', pw_pack_click: 'Tocco sulla ricarica', pw_plans: 'Tutti i piani aperti', pw_pclink: 'Link per il PC chiesto', pw_dl: 'Download dal paywall' };
  const pretty = (v) => {
    const s = String(v == null ? '' : v); if (STEP[s]) return STEP[s];
    const site = /^sito:(?:tab:)?(.+)$/.exec(s); if (site) return SITE_STEP[site[1]] || 'Sito · ' + site[1].replace(/_/g, ' ');
    const ev = s.replace(/^app:/, ''); if (STEP[ev]) return STEP[ev];
    const nice = typeof fname === 'function' ? fname(ev) : ev;
    return nice === ev ? ev.replace(/_/g, ' ') : nice;
  };
  function ticks(max, unit) {
    if (!(max > 0)) return [0, 1];
    if (unit === '%' && max > 50 && max <= 100) return [0, 25, 50, 75, 100];
    const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
    let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
    if (unit !== '%' && step < 1) step = 1;
    const out = []; for (let v = 0; v < max + step * 0.999; v += step) out.push(+v.toFixed(6));
    return out;
  }
  const sw = (k) => el('i', { style: '--c:var(--vz' + (k + 1) + ')' });
  function lineChart(c, series) {
    const wide = desk(), W = wide ? 640 : 340, H = wide ? 230 : 200, L = wide ? 46 : 38, R = 12, T = 10, B = 24, n = c.x.length;
    const vals = series.flatMap((s) => s.y.slice(0, n)).filter(isNum);
    const tk = ticks(vals.length ? Math.max(...vals) : 0, c.unit), top = tk[tk.length - 1] || 1;
    const X = (i) => n > 1 ? L + i * (W - L - R) / (n - 1) : (L + W - R) / 2, Y = (v) => T + (1 - v / top) * (H - T - B);
    const svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'ag-cv', role: 'img', tabindex: '0', 'aria-label': c.title + ': ' + series.map((s) => pretty(s.name)).join(', ') + '. Con le frecce scorri i valori, sotto c\'è la tabella.' });
    const add = (tag, at, text) => { const e = svgEl(tag, at); if (text != null) e.textContent = text; svg.append(e); return e; };
    for (const v of tk) { add('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'ag-cg' }); add('text', { x: L - 7, y: Y(v) + 4, 'text-anchor': 'end', class: 'ag-cx' }, nfmt(v, c.unit)); }
    const every = Math.max(1, Math.ceil(n / (wide ? 7 : 4)));
    c.x.forEach((lab, i) => { if ((n - 1 - i) % every) return; add('text', { x: X(i), y: H - 6, 'text-anchor': n > 1 && i === n - 1 ? 'end' : n > 1 && i === 0 ? 'start' : 'middle', class: 'ag-cx' }, pretty(lab)); });
    const cross = add('line', { x1: 0, x2: 0, y1: T, y2: H - B, class: 'ag-cc', visibility: 'hidden' }), dots = [];
    series.forEach((s, k) => {
      const col = '--c:var(--vz' + (k + 1) + ')'; let d = '', pen = false, last = -1;
      for (let i = 0; i < n; i++) { const v = s.y[i]; if (!isNum(v)) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; last = i; }
      if (d) add('path', { d, class: 'ag-ln', style: col });
      for (let i = 0; i < n; i++) { const v = s.y[i]; if (!isNum(v)) continue; if (i === last || (!isNum(s.y[i - 1]) && !isNum(s.y[i + 1]))) add('circle', { cx: X(i), cy: Y(v), r: i === last ? 4 : 3, class: 'ag-pt', style: col }); }
    });
    series.forEach((s, k) => dots.push(add('circle', { cx: 0, cy: 0, r: 4.5, class: 'ag-pt', style: '--c:var(--vz' + (k + 1) + ')', visibility: 'hidden' })));
    const tip = el('div', { class: 'ag-tip', hidden: true }), wrap = el('div', { class: 'ag-cvw' }, svg, tip);
    let cur = -1;
    const show = (i) => {
      if (i < 0 || i >= n) { cur = -1; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dots.forEach((o) => o.setAttribute('visibility', 'hidden')); return; }
      cur = i; cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      series.forEach((s, k) => { const v = s.y[i], ok = isNum(v); dots[k].setAttribute('visibility', ok ? 'visible' : 'hidden'); if (ok) { dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(v)); } });
      rc(tip, el('b', null, pretty(c.x[i])), series.map((s, k) => el('span', null, sw(k), series.length > 1 ? pretty(s.name) : null, el('em', null, nfmt(s.y[i], c.unit)))));
      tip.hidden = false;
      const w = wrap.clientWidth, px = X(i) / W * w, tw = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(w - tw, px + 12 + tw > w ? px - tw - 12 : px + 12)) + 'px';
    };
    const at = (e) => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; return n > 1 ? Math.max(0, Math.min(n - 1, Math.round((x - L) / ((W - L - R) / (n - 1))))) : 0; };
    svg.addEventListener('pointermove', (e) => show(at(e)));
    svg.addEventListener('pointerdown', (e) => show(at(e)));
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(-1); });
    svg.addEventListener('blur', () => show(-1));
    svg.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const f = e.key === 'ArrowRight'; show(Math.max(0, Math.min(n - 1, cur < 0 ? (f ? 0 : n - 1) : cur + (f ? 1 : -1)))); });
    return wrap;
  }
  // imbuto e barre: righe orizzontali sottili, un colore solo, il valore scritto accanto; con più gruppi si sceglie quale guardare
  function barChart(c, series, key) {
    const funnel = c.type === 'imbuto', pick = Math.min(series.length - 1, A.coh[key] || 0), s = series[pick], ys = s.y.filter(isNum);
    const base = funnel ? (isNum(s.y[0]) ? s.y[0] : ys[0] || 0) : Math.max(0, ...ys);
    const sel = series.length > 1 ? el('select', { class: 'search ag-coh', 'aria-label': 'Gruppo da guardare', onchange: (e) => { A.coh[key] = +e.target.value; fillWin(); } }, series.map((x, k) => el('option', { value: String(k), selected: k === pick }, pretty(x.name)))) : el('small', { class: 'muted' }, pretty(s.name));
    return [sel, el('div', { class: 'ag-bars' }, c.x.map((lab, i) => {
      const v = s.y[i], ok = isNum(v), w = ok && base > 0 ? Math.max(0, Math.min(100, v / base * 100)) : 0;
      return el('div', { class: 'ag-br' }, el('span', { class: 'ag-br-l', title: pretty(lab) }, pretty(lab)), el('span', { class: 'ag-br-b' }, ok ? el('i', { style: 'width:' + w.toFixed(1) + '%' }) : null),
        el('span', { class: 'ag-br-v' }, ok ? nfmt(v, c.unit) : funnel ? 'meno di 5' : '—', ok && funnel && i && base > 0 ? el('small', null, nfmt(v / base * 100, '%')) : null));
    }))];
  }
  function chartCard(c, key) {
    if (!c || !Array.isArray(c.x) || !c.x.length) return null;
    const all = (c.series || []).filter((s) => s && Array.isArray(s.y)); if (!all.length) return null;
    const line = c.type === 'linea', series = line ? all.slice(0, 4) : all.slice(0, 8);
    return el('figure', { class: 'ag-chart' },
      el('figcaption', { class: 'ag-chh' }, el('b', null, c.title), el('small', null, c.unit === '%' ? 'percentuale' : c.unit || '')),
      line ? [series.length > 1 ? el('div', { class: 'ag-lg' }, series.map((s, k) => el('span', null, sw(k), pretty(s.name)))) : el('small', { class: 'muted' }, pretty(series[0].name)), lineChart(c, series),
        all.length > series.length ? el('small', { class: 'muted' }, 'Altre ' + (all.length - series.length) + ' serie nella tabella') : null] : barChart(c, series, key),
      det('ct:' + key, 'ag-ct', 'Vedi i numeri', el('div', { class: 'ag-ct-w' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, ''), all.map((s) => el('th', { scope: 'col' }, pretty(s.name))))),
        el('tbody', null, c.x.map((lab, i) => el('tr', null, el('th', { scope: 'row' }, pretty(lab)), all.map((s) => el('td', null, nfmt(s.y[i], c.unit))))))))));
  }

  // ---------------------------------------------------------------- nella chat: la scheda di una modifica (con gli screen e Approva/Rifiuta) o di un report
  // lastChange: i messaggi che sono l'ultimo della loro modifica nella chat aperta (solo li' ci sono screen e pulsanti)
  let lastChange = new Set();
  function chatChange(c, fullCard) {
    const st = STAGE[c.stage] || [c.stage, 'no'], busy = !!A.busy, open = () => openChange(c.id);
    const kids = [el('div', { class: 'ag-it-top' }, el('span', { class: 'pill ' + st[1] }, st[0]), el('small', null, AREA[c.area] || c.area)), el('button', { class: 'ag-cw-t', type: 'button', onclick: open }, c.title)];
    if (fullCard && c.stage === 'anteprima') {
      const d = (A.chg[c.id] || {}).data, shots = shotsOf(d);
      if (c.shots && !d) loadChange(c.id);
      if (shots.length) kids.push(el('div', { class: 'ag-shr strip' }, shots.slice(0, 4).map((h) => shotBtn(shots, h)), shots.length > 4 ? el('button', { class: 'ag-shmore', type: 'button', onclick: open }, '+' + (shots.length - 4)) : null));
      else if (c.shots && !(A.chg[c.id] || {}).err) kids.push(el('small', { class: 'muted' }, 'Carico gli screen…'));
      kids.push(el('div', { class: 'row ag-it-a big' },
        el('button', { class: 'btn sm primary', type: 'button', disabled: busy, onclick: () => changeAct(c.id, 'approve') }, 'Approva e metti online'),
        el('button', { class: 'btn sm', type: 'button', onclick: () => openChange(c.id, null, true) }, 'Chiedi una modifica'),
        el('button', { class: 'btn sm ghost', type: 'button', disabled: busy, onclick: () => changeAct(c.id, 'reject') }, 'Rifiuta')));
    } else if (fullCard && c.stage === 'proposta') {
      kids.push(el('div', { class: 'row ag-it-a' },
        el('button', { class: 'btn sm primary', type: 'button', disabled: busy, onclick: () => changeAct(c.id, 'approve') }, 'Approva'),
        el('button', { class: 'btn sm', type: 'button', disabled: busy, onclick: () => changeAct(c.id, 'reject') }, 'Rifiuta'),
        el('button', { class: 'btn sm ghost', type: 'button', onclick: open }, 'Dettagli')));
    } else kids.push(el('div', { class: 'row ag-it-a' }, el('button', { class: 'btn sm ghost', type: 'button', onclick: open }, 'Apri')));
    return el('div', { class: 'ag-it compact ag-cc' }, kids);
  }
  function chatReport(id) {
    const r = ((prod() && prod().reports) || []).find((x) => x.id === id);
    return el('div', { class: 'ag-it compact ag-cc' }, el('div', { class: 'ag-it-top' }, el('span', { class: 'pill queued' }, 'Report'), r && r.period ? el('small', null, r.period) : null),
      el('button', { class: 'ag-cw-t', type: 'button', onclick: () => openReport(id) }, r ? r.title : 'Report del Data Analyst'),
      el('div', { class: 'row ag-it-a' }, el('button', { class: 'btn sm primary', type: 'button', onclick: () => openReport(id) }, 'Apri il report'), r && r.open ? el('small', { class: 'muted' }, r.open + ' proposte da decidere') : null));
  }
  function msgCard(m) {
    const c = m.change_id ? changeOf(m.change_id) : null;
    if (c) return chatChange(c, lastChange.has(m.id));
    if (m.report_id && prod()) return chatReport(m.report_id);
    return m.item ? itemCard(m.item, true) : null;
  }

  function refreshAll() { if (S.view === 'agents') { placeHead(); paint(); } }
  MOBILE.addEventListener('change', refreshAll);

  // ---------------------------------------------------------------- registrazione
  EXT.push({
    match: (v) => v === 'agents', allowed: () => !!ME && ME.role === 'owner',
    load: async (v, force) => { await loadState(force); if (chatShown() && A.thread && (force || !A.msgs[A.thread]) && !A.off) await refreshThread(A.thread); },
    render,
    onGo: (v) => {
      if (v === 'agents') return;
      closeSheet(); closeCard(); closeWin(); closeLb();
      if (!desk() && A.conv) { A.conv = false; A.tab = A.from || 'chat'; A.from = ''; }   // tornando, si riparte dall'ufficio e non dalla chat aperta
      document.body.classList.remove('ag-fullon', 'ag-convon', 'ag-kbon', 'no-ptr');
      stopOffice(); root = null; convFor = ''; convHost = null; A.menu = false;
    },
  });
})();
