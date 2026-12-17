import Tesseract from '../vendor/tesseract/tesseract.esm.min.js';

const vendor = path => new URL(`../vendor/${path}`, import.meta.url).href;
const SPARSE_TEXT = '11';
const SINGLE_WORD = '8';
let workerPromise = null;
let onProgress = () => {};

function getWorker() {
  workerPromise ??= (async () => {
    const worker = await Tesseract.createWorker('eng', 1, {
      workerPath: vendor('tesseract/worker.min.js'),
      corePath: vendor('tesseract').replace(/\/$/, ''),
      langPath: vendor('lang').replace(/\/$/, ''),
      logger: m => m.status === 'recognizing text' && onProgress(m.progress),
    });
    await worker.setParameters({ tessedit_pageseg_mode: SPARSE_TEXT });
    return worker;
  })().catch(err => { workerPromise = null; throw err; });
  return workerPromise;
}

// L'OCR rende meglio su pagine larghe circa 1200-2400 px.
function ocrScale(width) {
  if (width < 1100) return Math.min(3, 1400 / width);
  if (width > 2600) return 2400 / width;
  return 1;
}

/** Riporta l'output di Tesseract a parole semplici, in coordinate originali. */
export function toWords(data, scale) {
  const box = b => ({ x0: b.x0 / scale, y0: b.y0 / scale, x1: b.x1 / scale, y1: b.y1 / scale });
  return data.words.map(w => ({
    text: w.text,
    confidence: w.confidence,
    ...box(w.bbox),
    symbols: w.symbols.map(s => ({ text: s.text, ...box(s.bbox) })),
  }));
}

export async function recognize(canvas, progress) {
  onProgress = progress;
  const worker = await getWorker();
  const scale = ocrScale(canvas.width);
  let input = canvas;
  if (scale !== 1) {
    input = document.createElement('canvas');
    input.width = Math.round(canvas.width * scale);
    input.height = Math.round(canvas.height * scale);
    const ctx = input.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, input.width, input.height);
  }
  const { data } = await worker.recognize(input);
  return toWords(data, scale);
}

/** Rilegge da vicino singoli riquadri: una parola (o null) per ciascuno. */
export async function recognizeBoxes(canvas, boxes) {
  if (!boxes.length) return [];
  const worker = await getWorker();
  onProgress = () => {};
  await worker.setParameters({ tessedit_pageseg_mode: SINGLE_WORD });
  try {
    const words = [];
    for (const b of boxes) {
      const h = b.y1 - b.y0, pad = h * 0.5, scale = 48 / h;
      const crop = document.createElement('canvas');
      crop.width = Math.ceil((b.x1 - b.x0 + 2 * pad) * scale);
      crop.height = Math.ceil((h + 2 * pad) * scale);
      const ctx = crop.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + 2 * pad, h + 2 * pad, 0, 0, crop.width, crop.height);
      const { data } = await worker.recognize(crop);
      const text = data.words.map(w => w.text).join('');
      words.push(text ? { text, confidence: data.confidence } : null);
    }
    return words;
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: SPARSE_TEXT });
  }
}
