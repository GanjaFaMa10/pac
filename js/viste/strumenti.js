// Schermata "I tuoi strumenti": elenco e modulo per inserire il piano
import { SCALA_QUANTITA, oraDiRoma, dividiImporto } from '../calcoli/motore.js';

// Legge un numero scritto all'italiana: "2,50" va bene, i punti no
export function leggiNumero(testo, nome) {
  const pulito = testo.trim();
  if (!/^\d+(,\d+)?$/.test(pulito)) {
    throw new Error(`${nome}: scrivi solo cifre e la virgola per i decimali (es. 2500,50)`);
  }
  return Number(pulito.replace(',', '.'));
}
const scriviNumero = (n) => (n == null ? '' :
  n.toLocaleString('it-IT', { useGrouping: false, maximumFractionDigits: 8 }));
const centesimi = (n) => Math.round(n * 100);

const MODULO = `
  <label>Nome <input name="nome" required></label>
  <label>Broker <input name="broker" required></label>
  <label>ISIN (facoltativo) <input name="isin" maxlength="12"></label>
  <label>Obiettivo % <input name="obiettivo" inputmode="decimal"></label>
  <h3>Cosa possiedi già</h3>
  <label>Data di partenza <input name="partenza" type="date" required></label>
  <label>Quantità (0 se niente) <input name="quantita" inputmode="decimal" required></label>
  <label>Prezzo medio in euro <input name="prezzoMedio" inputmode="decimal"></label>
  <label>Commissioni già pagate, euro (facoltative) <input name="pagate" inputmode="decimal"></label>
  <h3>Piano di acquisto</h3>
  <label>Importo in euro <input name="importo" inputmode="decimal" required></label>
  <label>Frequenza <select name="frequenza">
    <option value="mensile">Mensile</option><option value="settimanale">Settimanale</option></select></label>
  <label data-se="mensile">Giorno del mese (1-31) <input name="giornoMese" inputmode="numeric" value="16"></label>
  <label data-se="settimanale">Giorno <select name="giornoSettimana">
    <option value="1">Lunedì</option><option value="2">Martedì</option><option value="3">Mercoledì</option>
    <option value="4">Giovedì</option><option value="5">Venerdì</option><option value="6">Sabato</option>
    <option value="7">Domenica</option></select></label>
  <label data-se="settimanale">Ora italiana <input name="ora" type="time" value="18:00"></label>
  <label>Commissione <select name="tipo">
    <option value="">Nessuna</option><option value="fissa">Fissa in euro</option>
    <option value="percentuale">Percentuale</option></select></label>
  <label data-se="commissione">Valore commissione <input name="valore" inputmode="decimal"></label>
  <label data-se="commissione">La commissione è <select name="modo">
    <option value="inclusa">inclusa nell'importo</option>
    <option value="aggiunta">aggiunta all'importo</option></select></label>
  <p class="errore" role="alert"></p>
  <button type="submit">Salva strumento</button>
  <button type="button" data-azione="annulla">Annulla</button>`;

// Trasforma i campi del modulo in uno strumento (o spiega cosa manca)
export function creaStrumento(c, esistente, oggi = oraDiRoma().data) {
  if (!c.nome.trim() || !c.broker.trim()) throw new Error('Scrivi nome e broker');
  if (!c.partenza || c.partenza < '2000-01-01' || c.partenza > oggi) {
    throw new Error('Controlla la data di partenza: non può essere futura né prima del 2000');
  }
  const quantita = Math.round(leggiNumero(c.quantita, 'Quantità') * SCALA_QUANTITA);
  const settimanale = c.frequenza === 'settimanale';
  const giorno = Number(settimanale ? c.giornoSettimana : c.giornoMese);
  if (!Number.isInteger(giorno) || giorno < 1 || giorno > 31) throw new Error('Giorno non valido');
  const commissione = !c.tipo ? null : {
    tipo: c.tipo,
    modo: c.modo,
    valore: c.tipo === 'fissa'
      ? centesimi(leggiNumero(c.valore, 'Commissione'))
      : leggiNumero(c.valore, 'Commissione'),
  };
  if (settimanale && !c.ora) throw new Error('Scrivi l’ora dell’acquisto');
  const importo = centesimi(leggiNumero(c.importo, 'Importo'));
  if (importo <= 0) throw new Error('L’importo deve essere maggiore di zero');
  const { commissione: costo } = dividiImporto(importo, commissione);
  if (commissione?.modo === 'inclusa' && costo >= importo) {
    throw new Error('La commissione inclusa deve essere minore dell’importo');
  }
  const obiettivo = c.obiettivo.trim() ? leggiNumero(c.obiettivo, 'Obiettivo') : 0;
  if (obiettivo > 100) throw new Error('L’obiettivo non può superare 100%');
  const prezzoMedio = quantita ? leggiNumero(c.prezzoMedio, 'Prezzo medio') : null;
  if (prezzoMedio === 0) throw new Error('Il prezzo medio deve essere maggiore di zero');
  const [prima, ...altre] = esistente?.regole ?? [];
  return {
    id: esistente?.id ?? crypto.randomUUID(),
    nome: c.nome.trim(),
    broker: c.broker.trim(),
    isin: c.isin.trim().toUpperCase(),
    obiettivo,
    inizio: {
      data: c.partenza,
      quantita,
      prezzoMedio,
      commissioni: c.pagate.trim() ? centesimi(leggiNumero(c.pagate, 'Commissioni pagate')) : null,
    },
    regole: [{
      ...prima,
      dal: c.partenza,
      importo,
      frequenza: c.frequenza,
      giorno,
      ora: settimanale ? c.ora : null,
      commissione,
      attivo: prima?.attivo ?? true,
    }, ...altre],
  };
}

function campiDa(s) {
  const i = s.inizio;
  const r = s.regole[0];
  const k = r.commissione;
  return {
    nome: s.nome, broker: s.broker, isin: s.isin, obiettivo: scriviNumero(s.obiettivo),
    partenza: i.data, quantita: scriviNumero(i.quantita / SCALA_QUANTITA),
    prezzoMedio: scriviNumero(i.prezzoMedio),
    pagate: scriviNumero(i.commissioni == null ? null : i.commissioni / 100),
    importo: scriviNumero(r.importo / 100), frequenza: r.frequenza,
    ...(r.frequenza === 'settimanale'
      ? { giornoSettimana: r.giorno, ora: r.ora } : { giornoMese: r.giorno }),
    tipo: k?.tipo ?? '', modo: k?.modo ?? 'inclusa',
    valore: k ? scriviNumero(k.tipo === 'fissa' ? k.valore / 100 : k.valore) : '',
  };
}

function elemento(tag, testo, padre) {
  const e = document.createElement(tag);
  e.textContent = testo;
  padre.append(e);
  return e;
}

// "salva" è la funzione di app.js che ricalcola e scrive i dati
export function mostraStrumenti(contenitore, dati, salva) {
  contenitore.replaceChildren();
  elemento('h2', 'I tuoi strumenti', contenitore);
  const totale = dati.strumenti.reduce((somma, s) => somma + s.obiettivo, 0);
  elemento('p', `Somma degli obiettivi: ${scriviNumero(Math.round(totale * 100) / 100)}%`, contenitore);

  for (const s of dati.strumenti) {
    const riga = elemento('section', '', contenitore);
    riga.style.padding = '12px 0';
    const r = s.regole.at(-1);
    elemento('p', `${s.nome} (${s.broker}): ${(r.importo / 100).toFixed(2).replace('.', ',')} € ${r.frequenza}`, riga);
    elemento('button', 'Modifica', riga).onclick = () => apriModulo(s);
    elemento('button', 'Elimina', riga).onclick = () => {
      if (!confirm(`Eliminare ${s.nome} e tutti i suoi acquisti?`)) return;
      salva({
        strumenti: dati.strumenti.filter((x) => x.id !== s.id),
        movimenti: dati.movimenti.filter((m) => m.strumento !== s.id),
      });
    };
  }
  elemento('button', 'Aggiungi strumento', contenitore).onclick = () => apriModulo();

  function apriModulo(esistente) {
    contenitore.replaceChildren();
    elemento('h2', esistente ? 'Modifica strumento' : 'Nuovo strumento', contenitore);
    const modulo = elemento('form', '', contenitore);
    modulo.innerHTML = MODULO; // testo fisso: i tuoi dati entrano solo come valori
    for (const etichetta of modulo.querySelectorAll('label')) {
      etichetta.style.display = 'block'; // un campo per riga
      etichetta.style.marginTop = '12px';
    }
    modulo.elements.partenza.value = oraDiRoma().data;
    if (esistente) {
      for (const [nome, valore] of Object.entries(campiDa(esistente))) {
        modulo.elements[nome].value = valore;
      }
    }
    const aggiorna = () => {
      const visibili = {
        mensile: modulo.elements.frequenza.value === 'mensile',
        settimanale: modulo.elements.frequenza.value === 'settimanale',
        commissione: modulo.elements.tipo.value !== '',
      };
      for (const e of modulo.querySelectorAll('[data-se]')) {
        e.style.display = visibili[e.dataset.se] ? 'block' : 'none';
      }
    };
    modulo.onchange = aggiorna;
    aggiorna();
    modulo.querySelector('[data-azione="annulla"]').onclick =
      () => mostraStrumenti(contenitore, dati, salva);
    modulo.onsubmit = async (evento) => {
      evento.preventDefault();
      try {
        const nuovo = creaStrumento(Object.fromEntries(new FormData(modulo)), esistente);
        const strumenti = esistente
          ? dati.strumenti.map((s) => (s.id === nuovo.id ? nuovo : s))
          : [...dati.strumenti, nuovo];
        await salva({ strumenti, movimenti: dati.movimenti });
      } catch (errore) {
        modulo.querySelector('.errore').textContent = errore.message;
      }
    };
  }
}
