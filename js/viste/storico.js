// Schermata "Storico": correggi, conferma, salta, elimina, pausa e nuovi importi
import { SCALA_QUANTITA, oraDiRoma, quantitaDa, dividiImporto } from '../calcoli/motore.js';
import { leggiNumero } from './strumenti.js';

let scelto = null; // strumento mostrato

const scrivi = (n) => (n == null ? '' :
  n.toLocaleString('it-IT', { useGrouping: false, maximumFractionDigits: 8 }));
const euro = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';
const giorno = (d) => d.split('-').reverse().join('/');

export function correggi(movimento, c, partenza, oggi = oraDiRoma().data) {
  if (!c.data || c.data <= partenza || c.data > oggi) {
    throw new Error('La data deve essere dopo la partenza e non futura');
  }
  const netto = Math.round(leggiNumero(c.netto, 'Importo investito') * 100);
  if (netto <= 0) throw new Error('L’importo deve essere maggiore di zero');
  const commissione = c.commissione.trim()
    ? Math.round(leggiNumero(c.commissione, 'Commissione') * 100) : 0;
  let prezzo = c.prezzo.trim() ? leggiNumero(c.prezzo, 'Prezzo') : null;
  let quantita = c.quantita.trim()
    ? Math.round(leggiNumero(c.quantita, 'Quantità') * SCALA_QUANTITA)
    : quantitaDa(netto, prezzo);
  if (!quantita) throw new Error('Scrivi la quantità oppure il prezzo');
  prezzo ??= netto / 100 / (quantita / SCALA_QUANTITA);
  return { ...movimento, data: c.data, netto, commissione, quantita, prezzo, stato: 'manuale' };
}

// Pausa o nuovo importo: aggiunge una regola valida da una data in poi
export function conVariazione(strumento, { dal, importo, attivo }) {
  if (!dal || dal <= strumento.inizio.data) {
    throw new Error('La data deve essere successiva alla partenza');
  }
  const ordinate = [...strumento.regole].sort((a, b) => a.dal.localeCompare(b.dal));
  const base = ordinate.filter((r) => r.dal <= dal).at(-1);
  const centesimi = Math.round(leggiNumero(importo, 'Importo') * 100);
  if (centesimi <= 0) throw new Error('L’importo deve essere maggiore di zero');
  if (base.commissione?.modo === 'inclusa'
      && dividiImporto(centesimi, base.commissione).netto <= 0) {
    throw new Error('L’importo deve superare la commissione');
  }
  const regole = [...ordinate.filter((r) => r.dal !== dal), { ...base, dal, importo: centesimi, attivo }]
    .sort((a, b) => a.dal.localeCompare(b.dal));
  return { ...strumento, regole };
}

function elemento(tag, testo, padre) {
  const e = document.createElement(tag);
  e.textContent = testo;
  padre.append(e);
  return e;
}

export function mostraStorico(contenitore, dati, salva) {
  const ridisegna = () => mostraStorico(contenitore, dati, salva);
  contenitore.replaceChildren();
  elemento('h2', 'Storico', contenitore);
  const s = dati.strumenti.find((x) => x.id === scelto) ?? dati.strumenti[0];
  if (!s) return elemento('p', 'Aggiungi prima uno strumento.', contenitore);
  scelto = s.id;

  const menu = elemento('select', '', contenitore);
  for (const x of dati.strumenti) elemento('option', x.nome, menu).value = x.id;
  menu.value = s.id;
  menu.onchange = () => { scelto = menu.value; ridisegna(); };

  const salvaStrumento = (nuovo) => salva({
    ...dati, strumenti: dati.strumenti.map((x) => (x.id === nuovo.id ? nuovo : x)),
  });
  const salvaMovimento = (nuovo) => salva({
    ...dati, movimenti: dati.movimenti.map((m) => (m.id === nuovo.id ? nuovo : m)),
  });

  // Modulo generico: campi = [nome, etichetta, tipo, valore]
  function modulo(titolo, campi, conferma) {
    contenitore.replaceChildren();
    elemento('h2', titolo, contenitore);
    const form = elemento('form', '', contenitore);
    for (const [nome, etichetta, tipo, valore] of campi) {
      const label = elemento('label', etichetta + ' ', form);
      label.style.display = 'block';
      label.style.marginTop = '12px';
      const campo = elemento(tipo === 'stato' ? 'select' : 'input', '', label);
      if (tipo === 'stato') {
        elemento('option', 'Attivo', campo).value = 'si';
        elemento('option', 'In pausa', campo).value = 'no';
      } else if (tipo === 'date') campo.type = 'date';
      else campo.inputMode = 'decimal';
      campo.name = nome;
      campo.value = valore;
    }
    const errore = elemento('p', '', form);
    elemento('button', 'Salva', form).type = 'submit';
    const annulla = elemento('button', 'Annulla', form);
    annulla.type = 'button';
    annulla.onclick = ridisegna;
    form.onsubmit = async (evento) => {
      evento.preventDefault();
      try {
        await conferma(Object.fromEntries(new FormData(form)));
      } catch (e) {
        errore.textContent = e.message;
      }
    };
  }

  elemento('button', 'Pausa o nuovo importo', contenitore).onclick = () => {
    const attuale = s.regole.at(-1);
    modulo('Da una data in poi', [
      ['dal', 'Valida dal', 'date', oraDiRoma().data],
      ['importo', 'Importo in euro', 'testo', scrivi(attuale.importo / 100)],
      ['attivo', 'Piano', 'stato', attuale.attivo ? 'si' : 'no'],
    ], (c) => salvaStrumento(conVariazione(s, { ...c, attivo: c.attivo === 'si' })));
  };

  for (const r of s.regole.slice(1)) {
    const riga = elemento('p', `Dal ${giorno(r.dal)}: ${r.attivo ? euro(r.importo) : 'in pausa'} `, contenitore);
    elemento('button', 'Togli variazione', riga).onclick =
      () => salvaStrumento({ ...s, regole: s.regole.filter((x) => x !== r) });
  }

  const elenco = dati.movimenti
    .filter((m) => m.strumento === s.id && m.stato !== 'eliminato')
    .reverse();
  if (!elenco.length) elemento('p', 'Nessun acquisto maturato.', contenitore);

  for (const m of elenco) {
    const riga = elemento('section', '', contenitore);
    riga.style.cssText = 'padding:12px 0;border-top:1px solid var(--linea)';
    const quantita = m.quantita == null ? 'prezzo mancante' : `quantità ${scrivi(m.quantita / SCALA_QUANTITA)}`;
    elemento('p', `${giorno(m.data)}: ${euro(m.netto)}`
      + (m.commissione ? ` + ${euro(m.commissione)} di commissione` : '')
      + ` (${m.stato}${m.stato === 'saltato' ? '' : ', ' + quantita})`, riga);
    const bottone = (testo, azione) => { elemento('button', testo, riga).onclick = azione; };

    if (m.stato === 'saltato') {
      bottone('Ripristina', () => salvaMovimento({ ...m, stato: m.precedente ?? 'stimato' }));
    } else {
      bottone('Correggi', () => modulo('Correggi acquisto', [
        ['data', 'Data', 'date', m.data],
        ['netto', 'Importo investito, senza commissione', 'testo', scrivi(m.netto / 100)],
        ['commissione', 'Commissione', 'testo', scrivi(m.commissione / 100)],
        ['quantita', 'Quantità (se vuota la calcolo dal prezzo)', 'testo',
          m.quantita == null ? '' : scrivi(m.quantita / SCALA_QUANTITA)],
        ['prezzo', 'Prezzo in euro', 'testo', scrivi(m.prezzo)],
      ], (c) => salvaMovimento(correggi(m, c, s.inizio.data))));
      // si conferma solo un acquisto che ha già la quantità
      if (m.stato === 'stimato' && m.quantita != null) {
        bottone('Conferma', () => salvaMovimento({ ...m, stato: 'confermato' }));
      }
      // ricorda lo stato di prima, così una correzione a mano non va persa
      bottone('Salta', () => salvaMovimento({ ...m, precedente: m.stato, stato: 'saltato' }));
    }
    bottone('Elimina', () => {
      if (confirm('Eliminare questo acquisto? Non ricomparirà.')) {
        salvaMovimento({ ...m, stato: 'eliminato' });
      }
    });
  }
}
