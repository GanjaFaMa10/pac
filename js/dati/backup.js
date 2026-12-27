// Backup cifrato con password ed esportazione CSV
import { SCALA_QUANTITA } from '../calcoli/motore.js';

const ITERAZIONI = 600_000; // rallenta chi prova a indovinare la password
export const LUNGHEZZA_MINIMA = 8;

// I byte cifrati vengono scritti come testo (Base64) per poterli mettere nel file
const inTesto = (byte) => btoa(Array.from(byte, (b) => String.fromCharCode(b)).join(''));
const inByte = (testo) => Uint8Array.from(atob(testo), (c) => c.charCodeAt(0));

// Trasforma la password in una chiave di cifratura (PBKDF2)
async function creaChiave(password, sale, iterazioni) {
  const base = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sale, iterations: iterazioni },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function creaBackup(dati, password) {
  if (password.length < LUNGHEZZA_MINIMA) {
    throw new Error(`La password deve avere almeno ${LUNGHEZZA_MINIMA} caratteri`);
  }
  // sale e iv sono numeri casuali, nuovi a ogni backup: non sono segreti
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiave = await creaChiave(password, sale, ITERAZIONI);
  const cifrato = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, chiave, new TextEncoder().encode(JSON.stringify(dati)));
  return JSON.stringify({
    app: 'PAC', formato: 1, iterazioni: ITERAZIONI,
    sale: inTesto(sale), iv: inTesto(iv), testo: inTesto(new Uint8Array(cifrato)),
  });
}

export async function leggiBackup(contenuto, password) {
  let file;
  try { file = JSON.parse(contenuto); } catch { file = null; }
  if (file?.app !== 'PAC' || file.formato !== 1) {
    throw new Error('Questo file non è un backup di PAC');
  }
  let dati;
  try {
    const chiave = await creaChiave(password, inByte(file.sale), file.iterazioni);
    const chiaro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: inByte(file.iv) }, chiave, inByte(file.testo));
    dati = JSON.parse(new TextDecoder().decode(chiaro));
  } catch {
    throw new Error('Password sbagliata o file danneggiato');
  }
  if (!Array.isArray(dati?.strumenti) || !Array.isArray(dati?.movimenti)) {
    throw new Error('Il backup non contiene dati validi');
  }
  return dati;
}

// CSV per Excel italiano: separatore ";" e virgola decimale
const numero = (n, cifre) => (n == null ? '' : n.toFixed(cifre).replace('.', ','));
const euro = (centesimi) => numero(centesimi == null ? null : centesimi / 100, 2);
const cella = (v) => (/[;"\n]/.test(v ?? '') ? `"${v.replaceAll('"', '""')}"` : v ?? '');

export function creaCSV({ strumenti, movimenti }) {
  const righe = [['Strumento', 'Broker', 'ISIN', 'Data', 'Stato', 'Netto EUR',
    'Commissione EUR', 'Totale EUR', 'Quantità', 'Prezzo EUR']];
  const riga = (s, data, stato, netto, commissione, quantita, prezzo) => righe.push([
    s.nome, s.broker, s.isin, data, stato, euro(netto), euro(commissione),
    euro(netto == null ? null : netto + (commissione ?? 0)),
    numero(quantita == null ? null : quantita / SCALA_QUANTITA, 8),
    prezzo == null ? '' : String(prezzo).replace('.', ','),
  ]);

  for (const s of strumenti) {
    const i = s.inizio;
    if (!i?.quantita) continue; // nessuna posizione iniziale
    const netto = i.prezzoMedio == null ? null
      : Math.round((i.quantita / SCALA_QUANTITA) * i.prezzoMedio * 100);
    riga(s, i.data, 'iniziale', netto, i.commissioni, i.quantita, i.prezzoMedio);
  }
  for (const m of movimenti) {
    if (m.stato === 'eliminato') continue;
    const s = strumenti.find((x) => x.id === m.strumento);
    if (s) riga(s, m.data, m.stato, m.netto, m.commissione, m.quantita, m.prezzo);
  }
  // Il primo carattere invisibile fa leggere bene le lettere accentate a Excel
  return '\uFEFF' + righe.map((r) => r.map(cella).join(';')).join('\r\n');
}

// Fa scaricare un file al browser
export function scaricaFile(nome, contenuto, tipo) {
  const indirizzo = URL.createObjectURL(new Blob([contenuto], { type: tipo }));
  const link = Object.assign(document.createElement('a'), { href: indirizzo, download: nome });
  link.click();
  setTimeout(() => URL.revokeObjectURL(indirizzo), 1000);
}
