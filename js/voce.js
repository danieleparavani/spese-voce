// Riconoscimento vocale del browser (Web Speech API) con riserva:
// se manca o non funziona, si usa la dettatura della tastiera nello stesso campo.

const Riconoscitore = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

// Errori che indicano che la voce del browser su questo telefono non va: si passa alla tastiera.
const ERRORI_BLOCCANTI = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'network']);

export const MESSAGGI_ERRORE = {
  'not-allowed': 'Il permesso del microfono è negato. Puoi concederlo dalle impostazioni del browser, oppure dettare con la tastiera.',
  'service-not-allowed': 'Il riconoscimento vocale del browser non è disponibile qui. Usa il microfono della tastiera per dettare.',
  'audio-capture': 'Non trovo un microfono funzionante. Usa il microfono della tastiera per dettare.',
  'network': 'Il riconoscimento vocale ha bisogno di internet. Senza rete usa il microfono della tastiera.',
  'language-not-supported': 'Il browser non riconosce l\'italiano. Usa il microfono della tastiera per dettare.',
  'no-speech': 'Non ho sentito nulla. Riprova parlando vicino al telefono.',
  'avvio': 'Il riconoscimento vocale non è partito. Usa il microfono della tastiera per dettare.',
};

export function voceDisponibile() {
  return Boolean(Riconoscitore);
}

/**
 * Ascolta una frase in italiano.
 * @param {{parziale:(t:string)=>void, finale:(t:string)=>void, errore:(codice:string, bloccante:boolean)=>void, fine:()=>void}} cb
 * @returns {{ferma:()=>void}}
 */
export function ascolta(cb) {
  const rec = new Riconoscitore();
  rec.lang = 'it-IT';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;

  let avviato = false;
  let finito = false;
  let testoFinale = '';
  let erroreSegnalato = false;

  // Su alcuni iPhone (app aperta dalla schermata Home) l'avvio non risponde mai: dopo 4 s si rinuncia.
  const timer = setTimeout(() => {
    if (!avviato && !finito) {
      erroreSegnalato = true;
      cb.errore('avvio', true);
      try { rec.abort(); } catch { /* già fermo */ }
      chiudi();
    }
  }, 4000);

  function chiudi() {
    if (finito) return;
    finito = true;
    clearTimeout(timer);
    cb.fine();
  }

  rec.onstart = () => { avviato = true; };
  rec.onaudiostart = () => { avviato = true; };
  rec.onresult = (e) => {
    let parziale = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) testoFinale += r[0].transcript;
      else parziale += r[0].transcript;
    }
    cb.parziale((testoFinale + parziale).trim());
  };
  rec.onerror = (e) => {
    if (e.error === 'aborted') return;
    erroreSegnalato = true;
    cb.errore(e.error, ERRORI_BLOCCANTI.has(e.error));
  };
  rec.onend = () => {
    if (testoFinale.trim()) cb.finale(testoFinale.trim());
    else if (!erroreSegnalato && avviato) cb.errore('no-speech', false);
    chiudi();
  };

  try {
    rec.start();
  } catch {
    erroreSegnalato = true;
    cb.errore('avvio', true);
    chiudi();
  }

  return {
    ferma() {
      try { rec.stop(); } catch { /* già fermo */ }
    },
  };
}
