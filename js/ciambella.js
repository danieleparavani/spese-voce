// Grafico a ciambella in SVG, senza librerie.

import { euro } from './formato.js';

const NS = 'http://www.w3.org/2000/svg';

function el(nome, attr = {}) {
  const e = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
  return e;
}

/**
 * @param {Array<{nome:string, colore:string, cent:number}>} fette ordinate dalla più grande
 * @param {number} totale in centesimi
 */
export function disegnaCiambella(fette, totale) {
  const R = 80;
  const SPESSORE = 26;
  const circ = 2 * Math.PI * R;
  const svg = el('svg', { viewBox: '0 0 200 200', role: 'img' });
  const descr = fette.map((f) => `${f.nome} ${euro(f.cent)}`).join(', ');
  svg.setAttribute('aria-label', totale ? `Totale ${euro(totale)}: ${descr}` : 'Nessuna spesa in questo mese');

  svg.appendChild(el('circle', { cx: 100, cy: 100, r: R, fill: 'none', stroke: 'var(--linea)', 'stroke-width': SPESSORE }));

  if (totale > 0) {
    const g = el('g', { transform: 'rotate(-90 100 100)' });
    let offset = 0;
    const spazio = fette.length > 1 ? 2 : 0; // piccola fessura tra le fette
    for (const f of fette) {
      const lunghezza = (f.cent / totale) * circ;
      const visibile = Math.max(lunghezza - spazio, 0.5);
      g.appendChild(el('circle', {
        cx: 100, cy: 100, r: R, fill: 'none',
        stroke: f.colore, 'stroke-width': SPESSORE,
        'stroke-dasharray': `${visibile} ${circ - visibile}`,
        'stroke-dashoffset': -offset,
      }));
      offset += lunghezza;
    }
    svg.appendChild(g);
  }

  const cifra = el('text', { x: 100, y: 100, 'text-anchor': 'middle', class: 'centro-cifra' });
  cifra.textContent = euro(totale);
  const sotto = el('text', { x: 100, y: 122, 'text-anchor': 'middle', class: 'centro-testo' });
  sotto.textContent = totale ? 'spesi nel mese' : 'nessuna spesa';
  svg.append(cifra, sotto);
  return svg;
}
