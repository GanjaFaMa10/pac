// Avvio dell'app: uso offline, lettura dei dati e recupero degli acquisti maturati
import { leggiDati, salvaDati, proteggiDati } from './dati/archivio.js';
import { allinea } from './calcoli/motore.js';
import { mostraStrumenti } from './viste/strumenti.js';

const stato = document.querySelector('#stato');
const schermata = document.createElement('div');
document.querySelector('main').append(schermata);

async function attivaOffline() {
  try {
    await navigator.serviceWorker?.register('./sw.js');
  } catch (errore) {
    console.warn('Uso offline non attivato:', errore);
  }
}

// Ricalcola gli acquisti, salva e ridisegna la schermata
async function aggiorna(dati) {
  const nuovi = { ...dati, movimenti: allinea(dati.strumenti, dati.movimenti) };
  await salvaDati(nuovi);
  stato.textContent = 'Archivio pronto. '
    + `Strumenti: ${nuovi.strumenti.length}, acquisti: ${nuovi.movimenti.length}.`;
  mostraStrumenti(schermata, nuovi, aggiorna);
}

async function avvia() {
  try {
    await aggiorna(await leggiDati());
    await proteggiDati();
  } catch (errore) {
    stato.textContent = 'Problema con i dati: ' + errore.message;
  }
}

attivaOffline();
avvia();
