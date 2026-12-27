// Salvataggio dei dati sul dispositivo (IndexedDB).
// Tutto sta in un solo documento: nella fase 6 basterà cifrare "dati".
const NOME_DATABASE = 'pac';
const TABELLA = 'documenti';
const CHIAVE = 'stato';
const FORMATO = 1;

const datiVuoti = () => ({ strumenti: [], movimenti: [] });

function apri() {
  return new Promise((riuscito, fallito) => {
    const richiesta = indexedDB.open(NOME_DATABASE, 1);
    // Eseguito solo la prima volta: crea la tabella
    richiesta.onupgradeneeded = () => richiesta.result.createObjectStore(TABELLA);
    richiesta.onsuccess = () => riuscito(richiesta.result);
    richiesta.onerror = () => fallito(richiesta.error);
  });
}

// Esegue una singola operazione e aspetta che sia davvero scritta
async function operazione(modo, azione) {
  const database = await apri();
  try {
    return await new Promise((riuscito, fallito) => {
      const transazione = database.transaction(TABELLA, modo);
      const richiesta = azione(transazione.objectStore(TABELLA));
      transazione.oncomplete = () => riuscito(richiesta.result);
      transazione.onabort = () => fallito(transazione.error);
    });
  } finally {
    database.close();
  }
}

export async function leggiDati() {
  const documento = await operazione('readonly', (tabella) => tabella.get(CHIAVE));
  if (!documento) return datiVuoti(); // primo avvio
  // Meglio fermarsi che sovrascrivere dati che non sappiamo leggere
  if (documento.formato !== FORMATO || documento.cifrato) {
    throw new Error('Dati salvati in un formato che questa versione non conosce');
  }
  return documento.dati;
}

export async function salvaDati(dati) {
  await operazione('readwrite', (tabella) =>
    tabella.put({ formato: FORMATO, cifrato: false, dati }, CHIAVE));
}

// Chiede al browser di non cancellare i dati se manca spazio
export async function proteggiDati() {
  return (await navigator.storage?.persist?.()) ?? false;
}
