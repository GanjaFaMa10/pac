// Avvio dell'app: attiva il service worker e mostra se è pronta offline
const stato = document.querySelector('#stato');

async function avvia() {
  if (!('serviceWorker' in navigator)) {
    stato.textContent = 'Questo browser non supporta l’uso offline.';
    return;
  }
  try {
    await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready; // aspetta che sia attivo
    stato.textContent = 'Versione di prova pronta anche offline.';
  } catch (errore) {
    stato.textContent = 'Uso offline non attivato: ' + errore.message;
  }
}

avvia();
