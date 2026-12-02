// Archivio sul telefono: IndexedDB. Nessun dato esce dal dispositivo.

const NOME_DB = 'spese-voce';
const VERSIONE_DB = 1;
let dbPromessa = null;

function apri() {
  if (dbPromessa) return dbPromessa;
  dbPromessa = new Promise((ok, ko) => {
    const req = indexedDB.open(NOME_DB, VERSIONE_DB);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('spese')) {
        const s = db.createObjectStore('spese', { keyPath: 'id' });
        s.createIndex('data', 'data');
      }
      if (!db.objectStoreNames.contains('impostazioni')) db.createObjectStore('impostazioni');
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error);
  });
  return dbPromessa;
}

function richiesta(req) {
  return new Promise((ok, ko) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error);
  });
}

async function transazione(store, modo, fn) {
  const db = await apri();
  return new Promise((ok, ko) => {
    const tx = db.transaction(store, modo);
    let risultato;
    Promise.resolve(fn(tx.objectStore(store))).then((r) => { risultato = r; });
    tx.oncomplete = () => ok(risultato);
    tx.onerror = () => ko(tx.error);
    tx.onabort = () => ko(tx.error);
  });
}

export function nuovoId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export const spese = {
  tutte: () => transazione('spese', 'readonly', (s) => richiesta(s.getAll())),
  salva: (spesa) => transazione('spese', 'readwrite', (s) => richiesta(s.put(spesa))),
  salvaMolte: (lista) => transazione('spese', 'readwrite', (s) => { lista.forEach((x) => s.put(x)); }),
  elimina: (id) => transazione('spese', 'readwrite', (s) => richiesta(s.delete(id))),
  svuota: () => transazione('spese', 'readwrite', (s) => richiesta(s.clear())),
};

export const impostazioni = {
  leggi: (chiave) => transazione('impostazioni', 'readonly', (s) => richiesta(s.get(chiave))),
  scrivi: (chiave, valore) => transazione('impostazioni', 'readwrite', (s) => richiesta(s.put(valore, chiave))),
};

/** Chiede al browser di non cancellare i dati quando manca spazio. */
export async function chiediPersistenza() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function statoPersistenza() {
  try {
    return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
  } catch {
    return null;
  }
}
