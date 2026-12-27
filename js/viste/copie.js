// Schermata "Backup": salva su file, ripristina ed esporta in CSV
import { creaBackup, leggiBackup, creaCSV, scaricaFile, LUNGHEZZA_MINIMA } from '../dati/backup.js';
import { oraDiRoma } from '../calcoli/motore.js';

let avviso = ''; // messaggio da mostrare dopo il ripristino

const PAGINA = `
  <h2>Backup</h2>
  <p class="avviso" role="status"></p>
  <form class="crea">
    <h3>Salva una copia cifrata</h3>
    <p>Almeno ${LUNGHEZZA_MINIMA} caratteri. Se dimentichi la password, il file non si apre più.</p>
    <label>Password <input name="password" type="password" autocomplete="new-password" required></label>
    <label>Ripeti password <input name="ripeti" type="password" autocomplete="new-password" required></label>
    <button type="submit">Scarica backup</button>
  </form>
  <form class="ripristina">
    <h3>Ripristina da un file</h3>
    <p>Sostituisce tutti i dati presenti nell’app.</p>
    <label>File di backup <input name="file" type="file" accept=".json,application/json" required></label>
    <label>Password del file <input name="password" type="password" autocomplete="off" required></label>
    <button type="submit">Ripristina</button>
  </form>
  <h3>Esporta per Excel</h3>
  <p>Il file CSV non è cifrato: chi lo apre legge i tuoi importi.</p>
  <button type="button" class="csv">Scarica CSV</button>`;

export function mostraCopie(contenitore, dati, salva) {
  contenitore.innerHTML = PAGINA; // testo fisso, senza dati tuoi
  for (const e of contenitore.querySelectorAll('h3, label')) {
    e.style.display = 'block';
    e.style.marginTop = '16px';
  }
  const messaggio = contenitore.querySelector('.avviso');
  messaggio.textContent = avviso;
  avviso = '';
  const oggi = oraDiRoma().data;

  // Collega un modulo alla sua azione e mostra esito o errore
  function collega(selettore, azione) {
    const form = contenitore.querySelector(selettore);
    form.onsubmit = async (evento) => {
      evento.preventDefault();
      messaggio.textContent = 'Attendi…';
      try {
        await azione(form.elements);
      } catch (errore) {
        messaggio.textContent = errore.message;
      }
      messaggio.scrollIntoView?.();
    };
  }

  collega('.crea', async (campi) => {
    const password = campi.password.value;
    if (password !== campi.ripeti.value) throw new Error('Le due password sono diverse');
    const contenuto = await creaBackup(dati, password);
    scaricaFile(`pac-backup-${oggi}.json`, contenuto, 'application/json');
    campi.password.value = campi.ripeti.value = '';
    messaggio.textContent = 'Backup creato: controlla nella cartella Download.';
  });

  collega('.ripristina', async (campi) => {
    const nuovi = await leggiBackup(await campi.file.files[0].text(), campi.password.value);
    const domanda = `Sostituire i dati attuali (${dati.strumenti.length} strumenti) `
      + `con quelli del file (${nuovi.strumenti.length} strumenti)?`;
    if (!confirm(domanda)) {
      messaggio.textContent = 'Ripristino annullato.';
      return;
    }
    avviso = 'Ripristino completato.';
    await salva(nuovi);
  });

  contenitore.querySelector('.csv').onclick = () => {
    scaricaFile(`pac-${oggi}.csv`, creaCSV(dati), 'text/csv;charset=utf-8');
    messaggio.textContent = 'CSV creato: controlla nella cartella Download.';
  };
}
