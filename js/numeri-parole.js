// Numeri scritti in parole italiane → numero intero.
// Costruisce una tabella di tutte le forme da 0 a 9999 (più alcune varianti comuni)
// e la usa per riconoscere sia parole composte ("centoventi") sia separate ("cento venti").

const UNITA = ['', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove',
  'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici',
  'diciassette', 'diciotto', 'diciannove'];
const DECINE = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];

/** Forme di un numero 1..99 (con elisione: ventuno, ventotto). */
function formeSotto100(n) {
  if (n < 20) return [UNITA[n]];
  const d = DECINE[Math.floor(n / 10)];
  const u = n % 10;
  if (u === 0) return [d];
  if (u === 1 || u === 8) return [d.slice(0, -1) + UNITA[u], d + UNITA[u]];
  return [d + UNITA[u]];
}

/** Forme di un numero 1..999. */
function formeSotto1000(n) {
  if (n < 100) return formeSotto100(n);
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const prefisso = c === 1 ? 'cento' : UNITA[c] + 'cento';
  if (resto === 0) return [prefisso];
  const out = [];
  for (const f of formeSotto100(resto)) {
    out.push(prefisso + f);
    // centotto, centottanta: elisione della "o" davanti a otto/ottanta
    if (f.startsWith('ott')) out.push(prefisso.slice(0, -1) + f);
  }
  return out;
}

function costruisciTabella() {
  const t = new Map();
  t.set('zero', 0);
  for (let n = 1; n < 10000; n++) {
    const migliaia = Math.floor(n / 1000);
    const resto = n % 1000;
    let teste;
    if (migliaia === 0) teste = [''];
    else if (migliaia === 1) teste = ['mille'];
    else teste = [UNITA[migliaia] + 'mila'];
    const code = resto === 0 ? [''] : formeSotto1000(resto);
    for (const a of teste) for (const b of code) {
      const parola = a + b;
      if (parola && !t.has(parola)) t.set(parola, n);
    }
  }
  // varianti frequenti nella dettatura
  t.set('un', 1);
  t.set('una', 1);
  return t;
}

const TABELLA = costruisciTabella();

/** Toglie accenti e maiuscole: "Ventitré" → "ventitre". */
export function normalizza(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Valore intero di una singola parola numerica, oppure null. */
export function parolaANumero(parola) {
  const p = normalizza(parola);
  return TABELLA.has(p) ? TABELLA.get(p) : null;
}
