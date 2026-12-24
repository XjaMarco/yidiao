// Segnalazione di una lettura sbagliata: parte solo quando la si invia, e arriva per email allo sviluppatore
// tramite FormSubmit (gratuito, senza account). Contiene l'immagine dello spartito e ciò che è stato letto.
import { DOUBT } from './clusters.js';

/** Indirizzo, o codice che FormSubmit dà dopo l'attivazione. Vuoto: il tasto non compare. */
export const REPORT_TO = '';
const MAX_SIDE = 2400;

export const reportUrl = (to = REPORT_TO) => `https://formsubmit.co/ajax/${encodeURIComponent(to)}`;

/** Campi di testo della segnalazione, nell'ordine in cui compaiono nell'email. */
export function reportFields({ name, from, to, items, lang, note }) {
  const chords = items.filter(i => i.kind === 'chord');
  const doubts = items.filter(i => i.confidence < DOUBT).length;
  return [
    ['_subject', `易调 – lettura sbagliata: ${name}`],
    ['_template', 'table'],
    ['_captcha', 'false'],
    ['Spartito', name],
    ['Tonalità', from ? (from === to ? from : `${from} → ${to}`) : '–'],
    ['Accordi letti', `${chords.length} (${doubts} da controllare)`],
    ['Elenco', chords.map(i => (i.confidence < DOUBT ? `${i.text || '?'}?` : i.text)).join(' ') || '–'],
    ['Nota', note.trim() || '–'],
    ['Lingua', lang],
  ];
}

/** Tutto ciò che serve per rifare la lettura: parole dell'OCR e accordi, così come sono ora. */
export function readingJson({ name, from, to, items, words, size }) {
  const round = box => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v)]));
  return JSON.stringify({
    name, from, to, size,
    items: items.map(i => ({ kind: i.kind, text: i.text, confidence: Math.round(i.confidence), box: round(i.box) })),
    words,
  });
}

function sheetImage(source) {
  const k = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * k);
  canvas.height = Math.round(source.height * k);
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
}

export async function sendReport(report, source) {
  const form = new FormData();
  for (const [k, v] of reportFields(report)) form.append(k, v);
  const file = report.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) || 'spartito';
  form.append('immagine', await sheetImage(source), `${file}.jpg`);
  form.append('lettura', new Blob([readingJson(report)], { type: 'application/json' }), `${file}.json`);
  const response = await fetch(reportUrl(), { method: 'POST', body: form, headers: { Accept: 'application/json' } });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || String(answer.success) !== 'true') throw new Error(answer.message || `HTTP ${response.status}`);
}
