// Formattazione di importi e date. Gli importi sono sempre interi in centesimi.

const fmtEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const fmtNumero = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function euro(cent) {
  return fmtEuro.format((cent || 0) / 100);
}

/** "1234,50" senza simbolo, per i campi di modifica e il CSV. */
export function numeroIt(cent) {
  return fmtNumero.format(cent / 100).replace(/\./g, '');
}

/** Legge un importo scritto nel campo: "1,50", "1.50", "1.234,50", "3". Restituisce centesimi o null. */
export function leggiImporto(testo) {
  if (testo == null) return null;
  let s = String(testo).trim().replace(/[€\s]/g, '');
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [int, dec = ''] = s.split('.');
  const cent = parseInt(int, 10) * 100 + parseInt((dec + '00').slice(0, 2), 10);
  return cent > 0 ? cent : null;
}

/** Data locale in formato AAAA-MM-GG (senza passare dal fuso UTC). */
export function isoGiorno(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function daIso(iso) {
  const [a, m, g] = iso.split('-').map(Number);
  return new Date(a, m - 1, g);
}

export function aggiungiGiorni(d, n) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

/** Lunedì della settimana che contiene d. */
export function lunedi(d) {
  const giorno = (d.getDay() + 6) % 7; // lunedì = 0
  return aggiungiGiorni(d, -giorno);
}

const fmtGiorno = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtMese = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });

/** "Oggi", "Ieri" o "martedì 3 dicembre". */
export function etichettaGiorno(iso, oggi = new Date()) {
  const o = isoGiorno(oggi);
  if (iso === o) return 'Oggi';
  if (iso === isoGiorno(aggiungiGiorni(oggi, -1))) return 'Ieri';
  const t = fmtGiorno.format(daIso(iso));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function etichettaMese(anno, mese) {
  const t = fmtMese.format(new Date(anno, mese, 1));
  return t.charAt(0).toUpperCase() + t.slice(1);
}
