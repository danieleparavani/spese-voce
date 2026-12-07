// Avvio, stato e schermate dell'app.

import { interpreta } from './interprete.js';
import { CATEGORIE_PREDEFINITE, ID_ALTRO } from './categorie.js';
import { spese as dbSpese, impostazioni, nuovoId, chiediPersistenza, statoPersistenza } from './db.js';
import { euro, numeroIt, leggiImporto, isoGiorno, lunedi, etichettaGiorno, etichettaMese } from './formato.js';
import { voceDisponibile, ascolta, MESSAGGI_ERRORE } from './voce.js';
import { creaCsv, creaBackup, analizzaBackup, scaricaFile } from './backup.js';
import { interpretaScontrino } from './scontrino.js';
import { leggiFoto, LetturaAnnullata } from './ocr.js';
import { disegnaCiambella } from './ciambella.js';
import { totaliGiornalieri, totaliMensili, confrontoCategorie, graficoGiornaliero, graficoMensile } from './grafici.js';

export const VERSIONE = '1.2.0';
const GIORNI_PROMEMORIA = 30;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const stato = {
  spese: [],
  categorie: [],
  ultimoBackup: null,
  primoUso: null,
  usaTastiera: false,
  vista: 'oggi',
  meseRiepilogo: null, // {anno, mese}
  filtroTesto: '',
  filtroCategoria: '',
  ascolto: null,
};

// ---------- utilità ----------

function oggi() { return new Date(); }

function categoria(id) {
  return stato.categorie.find((c) => c.id === id) || stato.categorie.find((c) => c.id === ID_ALTRO) || CATEGORIE_PREDEFINITE.at(-1);
}

function somma(lista) { return lista.reduce((t, s) => t + s.importoCent, 0); }

function ordinaSpese(lista) {
  return [...lista].sort((a, b) => b.data.localeCompare(a.data) || (b.creata || '').localeCompare(a.creata || ''));
}

function escapa(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function giorniDa(isoTimestamp) {
  if (!isoTimestamp) return null;
  return Math.floor((Date.now() - new Date(isoTimestamp).getTime()) / 86400000);
}

// ---------- avviso breve (toast) ----------

let timerToast = null;
function avviso(testo, annulla = null, durata = 5000) {
  const box = $('#avviso-toast');
  $('#toast-testo').textContent = testo;
  const btn = $('#toast-annulla');
  btn.hidden = !annulla;
  btn.onclick = annulla ? async () => { box.hidden = true; await annulla(); } : null;
  box.hidden = false;
  clearTimeout(timerToast);
  timerToast = setTimeout(() => { box.hidden = true; }, durata);
}

// ---------- dialogo di conferma ----------

function conferma({ titolo, testoHtml, si = 'Conferma', no = 'Annulla', pericolo = false }) {
  const d = $('#conferma');
  $('#conferma-titolo').textContent = titolo;
  $('#conferma-testo').innerHTML = testoHtml;
  $('#conferma-si').textContent = si;
  $('#conferma-no').textContent = no;
  $('#conferma-si').classList.toggle('btn-pericolo', pericolo);
  $('#conferma-si').classList.toggle('btn-primario', !pericolo);
  d.returnValue = '';
  d.showModal();
  return new Promise((ok) => {
    d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true });
  });
}

// ---------- navigazione ----------

function vai(vista) {
  stato.vista = vista;
  for (const sez of $$('.vista')) sez.hidden = sez.id !== 'vista-' + vista;
  for (const b of $$('.barra button')) {
    const attiva = b.dataset.vai === vista || (vista === 'guida' && b.dataset.vai === 'impostazioni');
    if (attiva) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  disegna();
  window.scrollTo(0, 0);
  if (location.hash !== '#' + vista) history.replaceState(null, '', '#' + vista);
}

// ---------- disegno delle schermate ----------

function voceHtml(s) {
  const c = categoria(s.categoriaId);
  return `<li><button type="button" class="voce" data-id="${escapa(s.id)}">
    <span class="bollo" style="--c:${escapa(c.colore)}" aria-hidden="true">${escapa(c.icona)}</span>
    <span class="voce-testo"><strong>${escapa(s.descrizione || c.nome)}</strong><span>${escapa(c.nome)}</span></span>
    <span class="voce-importo">${euro(s.importoCent)}</span>
  </button></li>`;
}

function disegnaOggi() {
  const o = oggi();
  const isoOggi = isoGiorno(o);
  const isoLun = isoGiorno(lunedi(o));
  const isoMese = isoOggi.slice(0, 7);
  const t = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).format(o);
  $('#data-oggi').textContent = t.charAt(0).toUpperCase() + t.slice(1);
  $('#tot-oggi').textContent = euro(somma(stato.spese.filter((s) => s.data === isoOggi)));
  $('#tot-settimana').textContent = euro(somma(stato.spese.filter((s) => s.data >= isoLun && s.data <= isoOggi)));
  $('#tot-mese').textContent = euro(somma(stato.spese.filter((s) => s.data.startsWith(isoMese) && s.data <= isoOggi)));

  const ultime = ordinaSpese(stato.spese).slice(0, 5);
  $('#lista-ultime').innerHTML = ultime.map(voceHtml).join('');
  $('#vuoto-ultime').hidden = ultime.length > 0;
  disegnaPromemoria();
}

function disegnaPromemoria() {
  const box = $('#promemoria-backup');
  if (!stato.spese.length) { box.hidden = true; return; }
  const riferimento = stato.ultimoBackup || stato.primoUso;
  const giorni = giorniDa(riferimento);
  if (giorni === null || giorni <= GIORNI_PROMEMORIA) { box.hidden = true; return; }
  $('#testo-promemoria').textContent = stato.ultimoBackup
    ? `L'ultimo backup è di ${giorni} giorni fa.`
    : 'Non hai ancora fatto un backup delle spese.';
  box.hidden = false;
}

function disegnaFiltroCategorie() {
  const sel = $('#filtro-categoria');
  const valore = stato.filtroCategoria;
  sel.innerHTML = '<option value="">Tutte le categorie</option>'
    + stato.categorie.map((c) => `<option value="${escapa(c.id)}">${escapa(c.icona)} ${escapa(c.nome)}</option>`).join('');
  sel.value = stato.categorie.some((c) => c.id === valore) ? valore : '';
}

function disegnaElenco() {
  disegnaFiltroCategorie();
  const testo = stato.filtroTesto.trim().toLowerCase();
  const filtrate = ordinaSpese(stato.spese).filter((s) =>
    (!stato.filtroCategoria || s.categoriaId === stato.filtroCategoria)
    && (!testo || (s.descrizione || '').toLowerCase().includes(testo) || categoria(s.categoriaId).nome.toLowerCase().includes(testo)));

  const perGiorno = new Map();
  for (const s of filtrate) {
    if (!perGiorno.has(s.data)) perGiorno.set(s.data, []);
    perGiorno.get(s.data).push(s);
  }
  $('#elenco-giorni').innerHTML = [...perGiorno].map(([data, lista]) => `
    <section class="giorno" aria-label="${escapa(etichettaGiorno(data))}">
      <div class="giorno-testa"><h2>${escapa(etichettaGiorno(data))}</h2><span>${euro(somma(lista))}</span></div>
      <ul class="lista-spese">${lista.map(voceHtml).join('')}</ul>
    </section>`).join('');
  const vuoto = $('#vuoto-elenco');
  vuoto.hidden = filtrate.length > 0;
  vuoto.textContent = stato.spese.length ? 'Nessuna spesa corrisponde alla ricerca.' : 'Ancora nessuna spesa. Aggiungila dalla schermata Oggi.';
}

function disegnaRiepilogo() {
  const o = oggi();
  if (!stato.meseRiepilogo) stato.meseRiepilogo = { anno: o.getFullYear(), mese: o.getMonth() };
  const { anno, mese } = stato.meseRiepilogo;
  const prefisso = `${anno}-${String(mese + 1).padStart(2, '0')}`;
  $('#nome-mese').textContent = etichettaMese(anno, mese);
  $('#mese-succ').disabled = anno > o.getFullYear() || (anno === o.getFullYear() && mese >= o.getMonth());

  const delMese = stato.spese.filter((s) => s.data.startsWith(prefisso));
  const totale = somma(delMese);
  const perCat = new Map();
  for (const s of delMese) perCat.set(s.categoriaId, (perCat.get(s.categoriaId) || 0) + s.importoCent);
  const fette = [...perCat].map(([id, cent]) => {
    const c = categoria(id);
    return { id, nome: c.nome, icona: c.icona, colore: c.colore, cent };
  }).sort((a, b) => b.cent - a.cent);

  const box = $('#ciambella');
  box.replaceChildren(disegnaCiambella(fette, totale));
  $('#legenda').innerHTML = fette.map((f) => {
    const perc = totale ? (f.cent / totale) * 100 : 0;
    return `<li style="--c:${escapa(f.colore)}"><span class="punto" aria-hidden="true"></span>
      <span>${escapa(f.icona)} ${escapa(f.nome)}</span>
      <span class="cifra">${euro(f.cent)}</span>
      <span class="perc">${perc.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%</span></li>`;
  }).join('') || '<li class="vuoto" style="display:block">Nessuna spesa registrata in questo mese.</li>';

  disegnaAndamento(anno, mese, totale);
}

const NOMI_MESE = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

function testoDelta(ora, prima) {
  if (!prima && !ora) return { classe: 'pari', testo: '=' };
  if (!prima) return { classe: 'su', testo: 'nuova', aria: 'nuova questo mese' };
  const p = ((ora - prima) / prima) * 100;
  const arrot = Math.round(p);
  if (arrot === 0) return { classe: 'pari', testo: '=', aria: 'uguale' };
  const segno = arrot > 0 ? '+' : '−';
  return { classe: arrot > 0 ? 'su' : 'giu', testo: `${arrot > 0 ? '▲' : '▼'} ${segno}${Math.abs(arrot)}%`,
    aria: `${arrot > 0 ? 'in aumento' : 'in calo'} del ${Math.abs(arrot)} per cento` };
}

function disegnaAndamento(anno, mese, totaleMese) {
  const o = oggi();
  const meseCorrente = anno === o.getFullYear() && mese === o.getMonth();

  // 1. giorno per giorno
  const giorni = totaliGiornalieri(stato.spese, anno, mese);
  $('#grafico-giorni').replaceChildren(graficoGiornaliero(giorni, { anno, mese, oggiGiorno: meseCorrente ? o.getDate() : null }));
  const giorniTrascorsi = meseCorrente ? o.getDate() : giorni.length;
  const piuCaro = giorni.reduce((a, b) => (b.cent > a.cent ? b : a), giorni[0]);
  $('#nota-giorni').textContent = totaleMese
    ? `In media ${euro(Math.round(totaleMese / giorniTrascorsi))} al giorno. Il giorno più caro: ${piuCaro.giorno} ${NOMI_MESE[mese]}, ${euro(piuCaro.cent)}.`
    : 'Nessuna spesa in questo mese.';

  // 2. ultimi 12 mesi
  const mesi = totaliMensili(stato.spese, anno, mese);
  $('#grafico-mesi').replaceChildren(graficoMensile(mesi));
  const conSpese = mesi.filter((m) => m.cent > 0);
  $('#nota-mesi').textContent = conSpese.length
    ? `Media dei mesi con spese: ${euro(Math.round(conSpese.reduce((t, m) => t + m.cent, 0) / conSpese.length))}. In evidenza ${NOMI_MESE[mese]}.`
    : 'Ancora nessuna spesa negli ultimi 12 mesi.';

  // 3. confronto con il mese prima, per categoria
  const prec = new Date(anno, mese - 1, 1);
  const nomePrec = NOMI_MESE[prec.getMonth()];
  // nel mese in corso si confronta lo stesso periodo (es. 1–12 dicembre con 1–12 novembre)
  const fino = meseCorrente && o.getDate() < giorni.length ? o.getDate() : null;
  const righe = confrontoCategorie(stato.spese, anno, mese, fino);
  const totOra = righe.reduce((t, r) => t + r.ora, 0);
  const totPrima = righe.reduce((t, r) => t + r.prima, 0);
  const dTot = testoDelta(totOra, totPrima);
  const periodo = (nome) => (fino ? (fino === 1 ? `1 ${nome}` : `1–${fino} ${nome}`) : nome);
  $('#titolo-confronto').textContent = `Rispetto a ${nomePrec}`;
  $('#nota-confronto').textContent = righe.length
    ? `${fino ? 'Stesso periodo: ' : 'In totale '}${euro(totOra)} (${periodo(NOMI_MESE[mese])}) contro ${euro(totPrima)} (${periodo(nomePrec)})${totPrima ? `, ${dTot.testo.replace(/[▲▼] /, '')}` : ''}.`
    : `Nessuna spesa né in ${periodo(NOMI_MESE[mese])} né in ${periodo(nomePrec)}.`;
  $('#confronto').innerHTML = righe.map((r) => {
    const c = categoria(r.categoriaId);
    const d = testoDelta(r.ora, r.prima);
    return `<li>
      <span class="nome">${escapa(c.icona)} ${escapa(c.nome)}</span>
      <span class="cifra">${euro(r.ora)}<span class="prima">prima ${euro(r.prima)}</span></span>
      <span class="delta ${d.classe}" aria-label="${escapa(d.aria || d.testo)}">${escapa(d.testo)}</span>
    </li>`;
  }).join('');
}

async function disegnaImpostazioni() {
  $('#lista-categorie').innerHTML = stato.categorie.map((c) => {
    const n = stato.spese.filter((s) => s.categoriaId === c.id).length;
    const parole = c.parole.length ? c.parole.slice(0, 4).join(', ') + (c.parole.length > 4 ? '…' : '') : 'nessuna parola chiave';
    return `<li><button type="button" class="voce" data-categoria="${escapa(c.id)}" aria-label="Modifica ${escapa(c.nome)}">
      <span class="bollo" style="--c:${escapa(c.colore)}" aria-hidden="true">${escapa(c.icona)}</span>
      <span class="voce-testo"><strong>${escapa(c.nome)}</strong><span>${escapa(parole)}</span></span>
      <span class="voce-importo">${n}</span></button></li>`;
  }).join('');

  const giorni = giorniDa(stato.ultimoBackup);
  $('#stato-backup').textContent = stato.ultimoBackup
    ? `Ultimo backup: ${giorni === 0 ? 'oggi' : giorni === 1 ? 'ieri' : giorni + ' giorni fa'}. Spese salvate: ${stato.spese.length}.`
    : `Non hai ancora fatto un backup. Spese salvate: ${stato.spese.length}.`;

  const persistente = await statoPersistenza();
  $('#stato-persistenza').textContent = persistente === true
    ? 'Il browser conserva i dati in modo persistente. Il backup resta comunque l\'unica copia di sicurezza.'
    : 'Il browser potrebbe cancellare i dati se il telefono resta senza spazio: fai backup regolari. Installare l\'app sulla schermata Home aiuta a conservarli.';

  $('#usa-tastiera').checked = stato.usaTastiera;
  $('#stato-voce').textContent = voceDisponibile()
    ? 'Questo browser ha il riconoscimento vocale. Se non funziona, attiva l\'opzione sopra.'
    : 'Questo browser non ha il riconoscimento vocale: per dettare si usa il microfono della tastiera.';
  $('#versione').textContent = `Versione ${VERSIONE}. I dati restano solo su questo telefono.`;
}

function disegna() {
  if (stato.vista === 'oggi') disegnaOggi();
  else if (stato.vista === 'spese') disegnaElenco();
  else if (stato.vista === 'riepilogo') disegnaRiepilogo();
  else if (stato.vista === 'impostazioni') disegnaImpostazioni();
}

// ---------- voce e inserimento ----------

const ICONA_MIC_PICCOLA = '<span class="tasto-mic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 1 0-7 0v5A3.5 3.5 0 0 0 12 15Zm-6.5-3.5a.9.9 0 0 1 1.8 0 4.7 4.7 0 0 0 9.4 0 .9.9 0 0 1 1.8 0 6.5 6.5 0 0 1-5.6 6.43V20a.9.9 0 0 1-1.8 0v-2.07A6.5 6.5 0 0 1 5.5 11.5Z"/></svg></span>';

function modalitaTastiera() {
  return !voceDisponibile() || stato.usaTastiera;
}

function aggiornaMicrofono() {
  const btn = $('#btn-microfono');
  const sugg = $('#suggerimento-voce');
  btn.classList.toggle('tastiera', modalitaTastiera());
  btn.setAttribute('aria-label', modalitaTastiera() ? 'Detta con il microfono della tastiera' : 'Detta la spesa');
  sugg.classList.remove('evidente');
  sugg.innerHTML = modalitaTastiera()
    ? `Usa il microfono della tastiera per dettare ${ICONA_MIC_PICCOLA}`
    : 'Tocca il microfono e di\' per esempio: «benzina quaranta euro».';
}

function mostraSuggerimentoTastiera(messaggio) {
  const sugg = $('#suggerimento-voce');
  sugg.classList.add('evidente');
  sugg.innerHTML = `${escapa(messaggio || 'Usa il microfono della tastiera per dettare')} ${ICONA_MIC_PICCOLA}`;
}

async function premiMicrofono() {
  const campo = $('#frase');
  if (stato.ascolto) { stato.ascolto.ferma(); return; }
  if (modalitaTastiera()) {
    campo.focus();
    mostraSuggerimentoTastiera('Usa il microfono della tastiera per dettare');
    return;
  }
  const btn = $('#btn-microfono');
  const sugg = $('#suggerimento-voce');
  btn.classList.add('ascolta');
  btn.setAttribute('aria-label', 'Smetti di ascoltare');
  sugg.classList.remove('evidente');
  sugg.textContent = 'Ti ascolto…';
  stato.ascolto = ascolta({
    parziale: (t) => { campo.value = t; },
    finale: (t) => { campo.value = t; apriConferma(t); },
    errore: async (codice, bloccante) => {
      if (bloccante) {
        // da ora su questo telefono si detta con la tastiera
        stato.usaTastiera = true;
        await impostazioni.scrivi('usaTastiera', true);
        aggiornaMicrofono();
        campo.focus();
      }
      mostraSuggerimentoTastiera(MESSAGGI_ERRORE[codice] || MESSAGGI_ERRORE['service-not-allowed']);
    },
    fine: () => {
      stato.ascolto = null;
      btn.classList.remove('ascolta');
      btn.setAttribute('aria-label', modalitaTastiera() ? 'Detta con il microfono della tastiera' : 'Detta la spesa');
      if (sugg.textContent === 'Ti ascolto…') aggiornaMicrofono();
    },
  });
}

// ---------- scheda di conferma / modifica ----------

let schedaCorrente = null; // {modo:'nuova'|'modifica', id?}

function disegnaSceltaCategorie(selezionata) {
  $('#s-categorie').innerHTML = stato.categorie.map((c) => `
    <label style="--c:${escapa(c.colore)}"><input type="radio" name="categoria" value="${escapa(c.id)}" ${c.id === selezionata ? 'checked' : ''}>
    <span aria-hidden="true">${escapa(c.icona)}</span>${escapa(c.nome)}</label>`).join('');
}

function segnaImportoMancante(mancante) {
  $('.campo-importo').classList.toggle('mancante', mancante);
  $('#avviso-importo').hidden = !mancante;
  $('#s-importo').setAttribute('aria-invalid', mancante ? 'true' : 'false');
}

function apriConferma(frase) {
  const testo = frase.trim();
  if (!testo) {
    $('#frase').focus();
    mostraSuggerimentoTastiera('Scrivi o detta cosa hai speso, per esempio «pane 2,40».');
    return;
  }
  apriNuova(interpreta(testo, { categorie: stato.categorie, oggi: oggi() }), { sottotitolo: `«${testo}»` });
}

/** Foto mostrata nella scheda: resta solo in memoria e si libera alla chiusura. */
let urlFoto = null;
function mostraFoto(file) {
  if (urlFoto) URL.revokeObjectURL(urlFoto);
  urlFoto = file ? URL.createObjectURL(file) : null;
  $('#s-foto').hidden = !urlFoto;
  $('#s-foto').setAttribute('aria-expanded', 'false');
  if (urlFoto) $('#s-foto-img').src = urlFoto; else $('#s-foto-img').removeAttribute('src');
}

/** Apre la scheda di conferma con i dati ricavati da una frase o da uno scontrino. */
function apriNuova(r, { titolo = 'Controlla la spesa', sottotitolo = '', foto = null } = {}) {
  schedaCorrente = { modo: 'nuova' };
  $('#titolo-scheda').textContent = titolo;
  $('#frase-originale').textContent = sottotitolo;
  mostraFoto(foto);
  $('#avviso-incerto').hidden = !r.importoIncerto;
  $('#avviso-data').hidden = r.dataTrovata !== false;
  $('#s-importo').value = r.importoCent ? numeroIt(r.importoCent) : '';
  $('#s-descrizione').value = r.descrizione;
  $('#s-data').value = r.data;
  $('#s-data').max = isoGiorno(oggi());
  disegnaSceltaCategorie(r.categoriaId);
  $('#avviso-categoria').hidden = r.categoriaTrovata;
  $('#avviso-importo').textContent = 'Non ho trovato l\'importo: scrivilo qui.';
  segnaImportoMancante(r.importoCent === null);
  $('#s-elimina').hidden = true;
  $('#s-salva').textContent = 'Salva';
  $('#scheda').showModal();
  if (r.importoCent === null) $('#s-importo').focus({ preventScroll: true });
  else $('#s-salva').focus({ preventScroll: true });
  $('#scheda').scrollTop = 0;
}

// ---------- scontrino fotografato ----------

let lettura = null; // AbortController della lettura in corso

async function leggiScontrino(file) {
  if (!file || lettura) return;
  const controllo = new AbortController();
  lettura = controllo;
  const testo = $('#lettura-testo');
  const barra = $('#lettura-barra');
  $('#riga-scontrino').hidden = true;
  $('#lettura').hidden = false;
  try {
    const letto = await leggiFoto(file, {
      segnale: controllo.signal,
      avanzamento: (fase, quota) => {
        const t = fase === 'leggo' ? 'Leggo lo scontrino…' : 'Preparo il lettore…';
        if (testo.textContent !== t) testo.textContent = t;
        if (fase === 'leggo') barra.value = quota; else barra.removeAttribute('value');
      },
    });
    // se nel frattempo è stata aperta un'altra scheda si aspetta che venga chiusa
    const aperta = $('dialog[open]');
    if (aperta) await new Promise((ok) => { aperta.addEventListener('close', ok, { once: true }); });
    vai('oggi');
    const r = interpretaScontrino(letto, { categorie: stato.categorie, oggi: oggi() });
    apriNuova(r, { titolo: 'Controlla lo scontrino', foto: file });
  } catch (err) {
    if (err instanceof LetturaAnnullata) return;
    console.warn('Lettura dello scontrino non riuscita:', err);
    avviso(navigator.onLine
      ? 'Non riesco a leggere questa foto. Riprova, oppure scrivi la spesa.'
      : 'La prima volta serve internet per scaricare il lettore. Intanto puoi scrivere la spesa.', null, 7000);
  } finally {
    lettura = null;
    $('#lettura').hidden = true;
    $('#riga-scontrino').hidden = false;
  }
}

function apriModifica(id) {
  const s = stato.spese.find((x) => x.id === id);
  if (!s) return;
  schedaCorrente = { modo: 'modifica', id };
  mostraFoto(null);
  $('#avviso-incerto').hidden = true;
  $('#avviso-data').hidden = true;
  $('#titolo-scheda').textContent = 'Modifica la spesa';
  $('#frase-originale').textContent = '';
  $('#s-importo').value = numeroIt(s.importoCent);
  $('#s-descrizione').value = s.descrizione;
  $('#s-data').value = s.data;
  $('#s-data').removeAttribute('max');
  disegnaSceltaCategorie(s.categoriaId);
  $('#avviso-categoria').hidden = true;
  segnaImportoMancante(false);
  $('#s-elimina').hidden = false;
  $('#s-salva').textContent = 'Salva modifiche';
  $('#scheda').showModal();
}

async function salvaScheda(e) {
  e.preventDefault();
  const cent = leggiImporto($('#s-importo').value);
  if (cent === null) {
    segnaImportoMancante(true);
    $('#avviso-importo').textContent = $('#s-importo').value.trim()
      ? 'Importo non valido: scrivilo come 12,50.'
      : 'Non ho trovato l\'importo: scrivilo qui.';
    $('#s-importo').focus();
    return;
  }
  const categoriaId = ($('#s-categorie input:checked') || {}).value || ID_ALTRO;
  const data = $('#s-data').value || isoGiorno(oggi());
  const descrizione = $('#s-descrizione').value.trim();
  const ora = new Date().toISOString();

  if (schedaCorrente.modo === 'nuova') {
    const spesa = { id: nuovoId(), importoCent: cent, descrizione, categoriaId, data, creata: ora, modificata: null };
    await dbSpese.salva(spesa);
    stato.spese.push(spesa);
    $('#scheda').close();
    $('#frase').value = '';
    aggiornaMicrofono();
    disegna();
    avviso(`Salvata: ${euro(cent)}${descrizione ? ' per ' + descrizione.toLowerCase() : ''}`, async () => {
      await dbSpese.elimina(spesa.id);
      stato.spese = stato.spese.filter((x) => x.id !== spesa.id);
      disegna();
      avviso('Spesa annullata', null, 2500);
    });
  } else {
    const s = stato.spese.find((x) => x.id === schedaCorrente.id);
    Object.assign(s, { importoCent: cent, descrizione, categoriaId, data, modificata: ora });
    await dbSpese.salva(s);
    $('#scheda').close();
    disegna();
    avviso('Modifiche salvate', null, 2500);
  }
}

async function eliminaDaScheda() {
  const s = stato.spese.find((x) => x.id === schedaCorrente.id);
  if (!s) return;
  $('#scheda').close();
  const ok = await conferma({
    titolo: 'Eliminare la spesa?',
    testoHtml: `<p>${escapa(s.descrizione || categoria(s.categoriaId).nome)}, ${euro(s.importoCent)}, ${escapa(etichettaGiorno(s.data).toLowerCase())}. Non si può recuperare.</p>`,
    si: 'Elimina', pericolo: true,
  });
  if (!ok) { $('#scheda').showModal(); return; }
  await dbSpese.elimina(s.id);
  stato.spese = stato.spese.filter((x) => x.id !== s.id);
  disegna();
  avviso('Spesa eliminata', null, 2500);
}

// ---------- categorie ----------

let categoriaInModifica = null;

function apriCategoria(id) {
  const c = id ? stato.categorie.find((x) => x.id === id) : null;
  categoriaInModifica = id || null;
  $('#titolo-cat').textContent = c ? 'Modifica categoria' : 'Nuova categoria';
  $('#c-nome').value = c ? c.nome : '';
  $('#c-icona').value = c ? c.icona : '🏷️';
  $('#c-colore').value = c ? c.colore : '#3D5AFE';
  $('#c-parole').value = c ? c.parole.join(', ') : '';
  $('#c-errore').hidden = true;
  $('#c-elimina').hidden = !c || c.id === ID_ALTRO;
  $('#scheda-categoria').showModal();
  if (!c) $('#c-nome').focus();
}

async function salvaCategorie() {
  await impostazioni.scrivi('categorie', stato.categorie);
}

async function salvaCategoria(e) {
  e.preventDefault();
  const nome = $('#c-nome').value.trim();
  const errore = $('#c-errore');
  if (!nome) { errore.textContent = 'Scrivi un nome per la categoria.'; errore.hidden = false; $('#c-nome').focus(); return; }
  if (stato.categorie.some((c) => c.nome.toLowerCase() === nome.toLowerCase() && c.id !== categoriaInModifica)) {
    errore.textContent = 'Esiste già una categoria con questo nome.'; errore.hidden = false; return;
  }
  const dati = {
    nome,
    icona: $('#c-icona').value.trim() || '🏷️',
    colore: $('#c-colore').value,
    parole: [...new Set($('#c-parole').value.split(/[,\n]/).map((p) => p.trim().toLowerCase()).filter(Boolean))],
  };
  if (categoriaInModifica) Object.assign(stato.categorie.find((c) => c.id === categoriaInModifica), dati);
  else stato.categorie.splice(stato.categorie.length - 1, 0, { id: 'cat-' + nuovoId().slice(0, 8), ...dati });
  await salvaCategorie();
  $('#scheda-categoria').close();
  disegna();
  avviso('Categoria salvata', null, 2500);
}

async function eliminaCategoria() {
  const c = stato.categorie.find((x) => x.id === categoriaInModifica);
  if (!c || c.id === ID_ALTRO) return;
  const collegate = stato.spese.filter((s) => s.categoriaId === c.id);
  $('#scheda-categoria').close();
  let destinazione = ID_ALTRO;
  if (collegate.length) {
    const opzioni = stato.categorie.filter((x) => x.id !== c.id)
      .map((x) => `<option value="${escapa(x.id)}" ${x.id === ID_ALTRO ? 'selected' : ''}>${escapa(x.icona)} ${escapa(x.nome)}</option>`).join('');
    const ok = await conferma({
      titolo: `Eliminare «${c.nome}»?`,
      testoHtml: `<p>Questa categoria ha ${collegate.length} ${collegate.length === 1 ? 'spesa' : 'spese'}. In quale categoria le sposto?</p>
        <label class="visually-hidden" for="sposta-in">Sposta le spese in</label>
        <select id="sposta-in">${opzioni}</select>`,
      si: 'Sposta ed elimina', pericolo: true,
    });
    if (!ok) return;
    destinazione = $('#sposta-in').value;
  } else {
    const ok = await conferma({ titolo: `Eliminare «${c.nome}»?`, testoHtml: '<p>Non ci sono spese in questa categoria.</p>', si: 'Elimina', pericolo: true });
    if (!ok) return;
  }
  for (const s of collegate) s.categoriaId = destinazione;
  if (collegate.length) await dbSpese.salvaMolte(collegate);
  stato.categorie = stato.categorie.filter((x) => x.id !== c.id);
  await salvaCategorie();
  disegna();
  avviso(collegate.length ? `Categoria eliminata, ${collegate.length} spese spostate in ${categoria(destinazione).nome}` : 'Categoria eliminata', null, 3500);
}

// ---------- backup ----------

function nomeFile(estensione) {
  return `spese-${isoGiorno(new Date())}.${estensione}`;
}

async function faiBackup() {
  scaricaFile(nomeFile('json'), creaBackup(stato.spese, stato.categorie), 'application/json');
  stato.ultimoBackup = new Date().toISOString();
  await impostazioni.scrivi('ultimoBackup', stato.ultimoBackup);
  disegna();
  avviso(`Backup creato con ${stato.spese.length} spese. Conserva il file fuori dal telefono.`, null, 4000);
}

function esportaCsv() {
  scaricaFile(nomeFile('csv'), creaCsv(stato.spese, stato.categorie), 'text/csv;charset=utf-8');
  avviso('File CSV pronto per Excel', null, 2500);
}

async function ripristina(file) {
  let analisi;
  try {
    analisi = analizzaBackup(await file.text(), stato.spese, stato.categorie);
  } catch (err) {
    await conferma({ titolo: 'Ripristino non riuscito', testoHtml: `<p>${escapa(err.message)}</p>`, si: 'Ho capito', no: 'Chiudi' });
    return;
  }
  const data = analisi.esportato ? new Date(analisi.esportato).toLocaleDateString('it-IT') : 'data sconosciuta';
  const righe = [
    `<li><strong>${analisi.nuove.length}</strong> spese da importare</li>`,
    analisi.doppioni ? `<li>${analisi.doppioni} già presenti, non verranno duplicate</li>` : '',
    analisi.scartate ? `<li>${analisi.scartate} non leggibili, saltate</li>` : '',
    analisi.categorieNuove.length ? `<li>${analisi.categorieNuove.length} categorie nuove</li>` : '',
  ].join('');
  if (!analisi.nuove.length && !analisi.categorieNuove.length) {
    await conferma({ titolo: 'Niente da importare', testoHtml: `<p>Backup del ${escapa(data)}: tutte le ${analisi.totaleNelFile} spese sono già presenti.</p>`, si: 'Ho capito', no: 'Chiudi' });
    return;
  }
  const ok = await conferma({
    titolo: 'Ripristinare il backup?',
    testoHtml: `<p>Backup del ${escapa(data)} con ${analisi.totaleNelFile} spese.</p><ul>${righe}</ul>`,
    si: `Importa ${analisi.nuove.length} spese`,
  });
  if (!ok) return;
  if (analisi.categorieNuove.length) {
    stato.categorie.splice(stato.categorie.length - 1, 0, ...analisi.categorieNuove);
    await salvaCategorie();
  }
  await dbSpese.salvaMolte(analisi.nuove);
  stato.spese.push(...analisi.nuove);
  disegna();
  avviso(`Importate ${analisi.nuove.length} spese`, null, 3500);
}

// ---------- aggiornamenti dell'app (service worker) ----------

function registraServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let ricaricando = false;
  const avevaController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // al primo avvio il service worker prende il controllo senza bisogno di ricaricare
    if (ricaricando || !avevaController) return;
    ricaricando = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const mostra = (sw) => {
      $('#aggiornamento').hidden = false;
      $('#btn-aggiorna').onclick = () => sw.postMessage({ tipo: 'ATTIVA' });
    };
    if (reg.waiting && avevaController) mostra(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nuovo = reg.installing;
      nuovo?.addEventListener('statechange', () => {
        if (nuovo.state === 'installed' && avevaController) mostra(nuovo);
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => { /* senza service worker l'app funziona lo stesso online */ });
}

// ---------- avvio ----------

async function carica() {
  const [spese, categorie, ultimoBackup, primoUso, usaTastiera] = await Promise.all([
    dbSpese.tutte(),
    impostazioni.leggi('categorie'),
    impostazioni.leggi('ultimoBackup'),
    impostazioni.leggi('primoUso'),
    impostazioni.leggi('usaTastiera'),
  ]);
  stato.spese = spese || [];
  stato.categorie = Array.isArray(categorie) && categorie.length ? categorie : structuredClone(CATEGORIE_PREDEFINITE);
  if (!stato.categorie.some((c) => c.id === ID_ALTRO)) stato.categorie.push(structuredClone(CATEGORIE_PREDEFINITE.at(-1)));
  stato.ultimoBackup = ultimoBackup || null;
  stato.usaTastiera = Boolean(usaTastiera);
  stato.primoUso = primoUso || new Date().toISOString();
  if (!primoUso) await impostazioni.scrivi('primoUso', stato.primoUso);
}

function collega() {
  for (const b of $$('[data-vai]')) b.addEventListener('click', () => vai(b.dataset.vai));
  for (const b of $$('[data-azione="backup"]')) b.addEventListener('click', faiBackup);

  $('#form-inserimento').addEventListener('submit', (e) => { e.preventDefault(); apriConferma($('#frase').value); });
  $('#btn-microfono').addEventListener('click', premiMicrofono);

  document.addEventListener('click', (e) => {
    const voce = e.target.closest('.voce[data-id]');
    if (voce) apriModifica(voce.dataset.id);
    const cat = e.target.closest('.voce[data-categoria]');
    if (cat) apriCategoria(cat.dataset.categoria);
  });

  $('#form-scheda').addEventListener('submit', salvaScheda);
  $('#s-annulla').addEventListener('click', () => $('#scheda').close());
  $('#s-elimina').addEventListener('click', eliminaDaScheda);
  $('#btn-foto').addEventListener('click', () => $('#file-foto').click());
  $('#btn-galleria').addEventListener('click', () => $('#file-galleria').click());
  for (const campo of [$('#file-foto'), $('#file-galleria')]) {
    campo.addEventListener('change', () => {
      const f = campo.files[0];
      campo.value = '';
      leggiScontrino(f);
    });
  }
  $('#lettura-annulla').addEventListener('click', () => lettura?.abort());
  $('#s-foto').addEventListener('click', () => {
    $('#s-foto').setAttribute('aria-expanded', String($('#s-foto').getAttribute('aria-expanded') !== 'true'));
  });
  $('#scheda').addEventListener('close', () => { if (schedaCorrente?.modo === 'nuova') mostraFoto(null); });
  $('#s-data').addEventListener('change', () => { $('#avviso-data').hidden = true; });

  $('#s-importo').addEventListener('input', () => {
    $('#avviso-incerto').hidden = true;
    if (leggiImporto($('#s-importo').value) !== null) segnaImportoMancante(false);
  });
  $('#s-categorie').addEventListener('change', () => { $('#avviso-categoria').hidden = true; });

  $('#cerca').addEventListener('input', (e) => { stato.filtroTesto = e.target.value; disegnaElenco(); });
  $('#filtro-categoria').addEventListener('change', (e) => { stato.filtroCategoria = e.target.value; disegnaElenco(); });

  $('#mese-prec').addEventListener('click', () => {
    const m = stato.meseRiepilogo;
    stato.meseRiepilogo = m.mese === 0 ? { anno: m.anno - 1, mese: 11 } : { anno: m.anno, mese: m.mese - 1 };
    disegnaRiepilogo();
  });
  $('#mese-succ').addEventListener('click', () => {
    const m = stato.meseRiepilogo;
    stato.meseRiepilogo = m.mese === 11 ? { anno: m.anno + 1, mese: 0 } : { anno: m.anno, mese: m.mese + 1 };
    disegnaRiepilogo();
  });

  $('#btn-nuova-categoria').addEventListener('click', () => apriCategoria(null));
  $('#form-categoria').addEventListener('submit', salvaCategoria);
  $('#c-annulla').addEventListener('click', () => $('#scheda-categoria').close());
  $('#c-elimina').addEventListener('click', eliminaCategoria);

  $('#btn-csv').addEventListener('click', esportaCsv);
  $('#btn-ripristina').addEventListener('click', () => $('#file-backup').click());
  $('#file-backup').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) await ripristina(f);
  });

  $('#usa-tastiera').addEventListener('change', async (e) => {
    stato.usaTastiera = e.target.checked;
    await impostazioni.scrivi('usaTastiera', stato.usaTastiera);
    aggiornaMicrofono();
  });

  // tocco fuori dalla scheda = chiudi
  for (const d of $$('dialog.scheda')) {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  }
}

async function avvia() {
  await carica();
  collega();
  aggiornaMicrofono();
  const iniziale = location.hash.slice(1);
  vai(['oggi', 'spese', 'riepilogo', 'impostazioni', 'guida'].includes(iniziale) ? iniziale : 'oggi');
  chiediPersistenza();
  registraServiceWorker();
  document.documentElement.dataset.pronta = 'si';
}

// esposto solo per i test automatici
window.__speseVoce = { stato, VERSIONE };

avvia().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('afterbegin',
    `<p role="alert" style="padding:16px;background:#fde;color:#600">L'app non è riuscita a partire: ${escapa(err.message)}. Prova a ricaricare la pagina.</p>`);
});
