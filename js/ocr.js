// Lettura del testo di una foto, tutta sul telefono (Tesseract, file in vendor/ocr/).
// La foto non viene inviata né salvata. Il lettore si scarica solo al primo uso, poi resta in cache.

const BASE = new URL('../vendor/ocr/', import.meta.url).href;
const LATO_LUNGO = 2400;
const LATO_CORTO = 1300;

async function apriImmagine(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // rispetta l'orientamento della foto
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Grigi e luce uniforme: toglie ombre e sfondo dividendo ogni punto per la luminosità media attorno. */
export function uniformaLuce(rgba, w, h) {
  const grigi = new Float32Array(w * h);
  for (let i = 0; i < grigi.length; i++) grigi[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  const somma = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let riga = 0;
    for (let x = 0; x < w; x++) {
      riga += grigi[y * w + x];
      somma[(y + 1) * (w + 1) + x + 1] = somma[y * (w + 1) + x + 1] + riga;
    }
  }
  const r = Math.max(12, Math.round(Math.min(w, h) / 24));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r); const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r); const x1 = Math.min(w, x + r + 1);
      const s = somma[y1 * (w + 1) + x1] - somma[y0 * (w + 1) + x1] - somma[y1 * (w + 1) + x0] + somma[y0 * (w + 1) + x0];
      const rapporto = grigi[y * w + x] / (s / ((x1 - x0) * (y1 - y0)) + 1);
      const v = Math.max(0, Math.min(255, (rapporto - 0.45) * 510));
      const i = (y * w + x) * 4;
      rgba[i] = v; rgba[i + 1] = v; rgba[i + 2] = v; rgba[i + 3] = 255;
    }
  }
}

async function preparaFoto(file) {
  const img = await apriImmagine(file);
  const [iw, ih] = [img.naturalWidth, img.naturalHeight];
  const scala = Math.min(LATO_LUNGO / Math.max(iw, ih), LATO_CORTO / Math.min(iw, ih), 2);
  const w = Math.max(1, Math.round(iw * scala));
  const h = Math.max(1, Math.round(ih * scala));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const dati = ctx.getImageData(0, 0, w, h);
  uniformaLuce(dati.data, w, h);
  ctx.putImageData(dati, 0, 0);
  return canvas;
}

export class LetturaAnnullata extends Error {}

/**
 * Legge il testo di una foto.
 * @param {File} file
 * @param {{avanzamento:(fase:'preparo'|'leggo', quota:number)=>void, segnale:AbortSignal}} opzioni
 * @returns {Promise<string>}
 */
export async function leggiFoto(file, { avanzamento, segnale }) {
  let worker = null;
  let rifiuta;
  const interrotta = new Promise((_, ko) => { rifiuta = ko; });
  interrotta.catch(() => {});
  segnale.addEventListener('abort', () => rifiuta(new LetturaAnnullata()), { once: true });

  const lavoro = (async () => {
    avanzamento('preparo', 0);
    const canvas = await preparaFoto(file);
    const { createWorker } = (await import(BASE + 'tesseract.esm.min.js')).default;
    worker = await createWorker('ita', 1, {
      workerPath: BASE + 'worker.min.js',
      corePath: BASE.replace(/\/$/, ''),
      langPath: BASE.replace(/\/$/, ''),
      workerBlobURL: false, // così anche questi file passano dalla cache offline
      cacheMethod: 'none',
      logger: (m) => { if (m.status === 'recognizing text') avanzamento('leggo', m.progress); },
      errorHandler: (e) => rifiuta(e instanceof Error ? e : new Error(String(e))),
    });
    if (segnale.aborted) throw new LetturaAnnullata();
    await worker.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1', user_defined_dpi: '300' });
    const { data } = await worker.recognize(canvas, { rotateAuto: true });
    return data.text;
  })();
  lavoro.catch(() => {});

  try {
    return await Promise.race([lavoro, interrotta]);
  } finally {
    // libera la memoria anche se l'annullamento arriva mentre il lettore si sta avviando
    if (worker) worker.terminate();
    else lavoro.finally(() => worker?.terminate()).catch(() => {});
  }
}
