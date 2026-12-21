// Anteprima dell'onboarding di Studio dentro il pannello (sezione «Onboarding», onboarding.js del pannello).
// Riceve la bozza solo dal pannello che la contiene (stessa origine, finestra madre diretta) e la disegna col modulo vero di Studio,
// in modalità anteprima: nessuna chiamata, niente salvato. Messaggi: {ob:'config', data, goto} in arrivo, {ob:'pronto'} in uscita.
import { mountOnboarding } from './onboarding.js?v=1';

const inFrame = window.parent && window.parent !== window;
let ob = null;
const ok = (d) => d && typeof d === 'object' && Array.isArray(d.domande);

if (!inFrame) {
  document.querySelector('.pv-out').hidden = false;
} else {
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent) return;
    const m = e.data;
    if (!m || m.ob !== 'config' || !ok(m.data)) return;
    const goto = m.goto === undefined ? null : m.goto;
    try {
      // una volta sola: poi update() cambia domande, lingua e domanda aperta senza rifare la pagina
      // (di nuovo solo se il pannello passa da Computer a Telefono: la cornice cambia larghezza)
      const device = innerWidth < 600 ? 'tel' : 'pc';
      if (ob && ob.device !== device) { ob.inst.destroy(); ob = null; }
      if (!ob) ob = { device, inst: mountOnboarding({ data: m.data, lang: m.data.lang || 'it', device, mediaBase: 'https://noonframe.com/studio/media/', preview: true, ref: '' }) };
      ob.inst.update(m.data, goto);
    } catch (err) {
      console.error(err);
    }
  });
  window.parent.postMessage({ ob: 'pronto' }, location.origin);
}
