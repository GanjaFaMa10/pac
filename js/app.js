// Avvio dell'app, scelta della schermata e recupero degli acquisti maturati
import { leggiDati, salvaDati, proteggiDati } from './dati/archivio.js';
import { allinea } from './calcoli/motore.js';
import { mostraStrumenti } from './viste/strumenti.js';
import { mostraStorico } from './viste/storico.js';
import { mostraCopie } from './viste/copie.js';

const stato = document.querySelector('#stato');
const principale = document.querySelector('main');
const barra = document.createElement('nav');
const schermata = document.createElement('div');
principale.append(barra, schermata);

const viste = { Strumenti: mostraStrumenti, Storico: mostraStorico, Backup: mostraCopie };
let vista = 'Strumenti';
let datiAttuali;

for (const nome of Object.keys(viste)) {
  const bottone = document.createElement('button');
  bottone.textContent = nome;
  bottone.onclick = () => { vista = nome; disegna(); };
  barra.append(bottone);
}

function disegna() {
  if (datiAttuali) viste[vista](schermata, datiAttuali, aggiorna);
}

// Ricalcola gli acquisti, salva e ridisegna
async function aggiorna(dati) {
  const nuovi = { ...dati, movimenti: allinea(dati.strumenti, dati.movimenti) };
  await salvaDati(nuovi);
  datiAttuali = nuovi;
  stato.textContent = 'Archivio pronto. '
    + `Strumenti: ${nuovi.strumenti.length}, acquisti: ${nuovi.movimenti.length}.`;
  disegna();
}

async function avvia() {
  try {
    await aggiorna(await leggiDati());
    await proteggiDati();
  } catch (errore) {
    stato.textContent = 'Problema con i dati: ' + errore.message;
  }
}

// Android può riprendere l'app dal sottofondo senza ricaricarla.
// Non ridisegna se stai compilando un modulo.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !schermata.querySelector('form')) avvia();
});

navigator.serviceWorker?.register('./sw.js')
  .catch((errore) => console.warn('Uso offline non attivato:', errore));
avvia();
