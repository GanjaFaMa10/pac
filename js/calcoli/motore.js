// Motore PAC: calcola gli acquisti maturati. Non salva e non disegna nulla.
// Unità: importi in centesimi; quantità in centomilionesimi (1 = 0,00000001); prezzi in euro.
export const SCALA_QUANTITA = 100_000_000;

// Data e ora italiane, con l'ora legale già gestita dal telefono
export function oraDiRoma(momento = new Date()) {
  const testo = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  }).format(momento); // esempio: "2027-01-11 18:00"
  const [data, ora] = testo.split(' ');
  return { data, ora };
}

export function quantitaDa(netto, prezzo) {
  return prezzo > 0 ? Math.round((netto / 100 / prezzo) * SCALA_QUANTITA) : null;
}

// Commissione "inclusa": l'importo è quanto paghi in tutto.
// Commissione "aggiunta": l'importo è quanto investi, la commissione va sopra.
export function dividiImporto(importo, commissione) {
  if (!commissione) return { netto: importo, commissione: 0 };
  const costo = commissione.tipo === 'percentuale'
    ? Math.round((importo * commissione.valore) / 100) // valore 1.5 = 1,5%
    : commissione.valore; // fissa, in centesimi
  return {
    netto: commissione.modo === 'aggiunta' ? importo : importo - costo,
    commissione: costo,
  };
}

function giornoDopo(data) {
  const d = new Date(data + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Vale l'ultima regola iniziata entro quel giorno
function regolaDel(regole, data) {
  return regole
    .filter((r) => r.dal <= data)
    .sort((a, b) => a.dal.localeCompare(b.dal))
    .at(-1);
}

function eGiornoDiAcquisto(regola, data) {
  const [anno, mese, giorno] = data.split('-').map(Number);
  if (regola.frequenza === 'settimanale') {
    const settimana = new Date(data + 'T12:00:00Z').getUTCDay() || 7; // 1 = lunedì
    return settimana === regola.giorno;
  }
  const ultimoDelMese = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  return giorno === Math.min(regola.giorno, ultimoDelMese);
}

// Acquisti previsti per uno strumento, solo DOPO la sua data di partenza
export function acquistiPrevisti(strumento, adesso) {
  const previsti = [];
  const partenza = strumento.inizio?.data;
  if (!partenza) return previsti;

  for (let data = giornoDopo(partenza); data <= adesso.data; data = giornoDopo(data)) {
    const regola = regolaDel(strumento.regole, data);
    if (!regola || !regola.attivo || !eGiornoDiAcquisto(regola, data)) continue;
    if (data === adesso.data && regola.ora && adesso.ora < regola.ora) continue;
    previsti.push({
      id: `${strumento.id}_${data}`,
      strumento: strumento.id,
      data,
      ...dividiImporto(regola.importo, regola.commissione),
    });
  }
  return previsti;
}

// Restituisce il nuovo elenco dei movimenti.
// Cambia solo quelli "stimato": confermati, manuali, saltati ed eliminati restano.
export function allinea(strumenti, movimenti, adesso = oraDiRoma()) {
  const previsti = new Map(
    strumenti.flatMap((s) => acquistiPrevisti(s, adesso)).map((p) => [p.id, p])
  );
  const risultato = [];

  for (const movimento of movimenti) {
    const previsto = previsti.get(movimento.id);
    previsti.delete(movimento.id);
    if (movimento.stato !== 'stimato') {
      risultato.push(movimento);
    } else if (previsto) {
      const prezzo = movimento.prezzo;
      risultato.push({ ...movimento, ...previsto, quantita: quantitaDa(previsto.netto, prezzo) });
    } // uno stimato non più previsto (es. pausa retroattiva) viene tolto
  }

  for (const nuovo of previsti.values()) {
    risultato.push({ ...nuovo, prezzo: null, quantita: null, stato: 'stimato' });
  }
  return risultato.sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
}
