import Tesseract from '../vendor/tesseract/tesseract.esm.min.js';

const vendor = path => new URL(`../vendor/${path}`, import.meta.url).href;
// Modi di lettura di Tesseract: testo sparso, riga, singolo carattere.
const PAGE = { tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' };
const LINE = { tessedit_pageseg_mode: '7', tessedit_char_whitelist: 'ABCDEFGabdgijmnosu#/()+-12345679' };
const LETTER = { tessedit_pageseg_mode: '10', tessedit_char_whitelist: 'ABCDEFG' };
const CAP_HEIGHT = 40;

let workerPromise = null;
let onProgress = () => {};

function getWorker() {
  workerPromise ??= Tesseract.createWorker('eng', 1, {
    workerPath: vendor('tesseract/worker.min.js'),
    corePath: vendor('tesseract'),
    langPath: vendor('lang'),
    logger: m => m.status === 'recognizing text' && onProgress(m.progress),
  }).catch(err => { workerPromise = null; throw err; });
  return workerPromise;
}

/** Porta la pagina alla larghezza a cui l'OCR è più preciso. */
export function toReadingSize(canvas) {
  const scale = canvas.width < 1100 || canvas.width > 1500 ? 1280 / canvas.width : 1;
  if (scale === 1) return { canvas, scale };
  const out = document.createElement('canvas');
  out.width = Math.round(canvas.width * scale);
  out.height = Math.round(canvas.height * scale);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return { canvas: out, scale };
}

const box = ({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 });

export async function recognize(canvas, progress) {
  onProgress = progress;
  const worker = await getWorker();
  await worker.setParameters(PAGE);
  const { data } = await worker.recognize(canvas);
  onProgress = () => {};
  return data.words.map(w => ({
    text: w.text, confidence: w.confidence, ...box(w.bbox),
    symbols: w.symbols.map(s => ({ text: s.text, ...box(s.bbox) })),
  }));
}

/** Rilegge i ritagli di cutCluster: {text, confidence} o null per ciascuno. */
export async function reread(cuts) {
  const worker = await getWorker(), results = [];
  for (const cut of cuts) {
    const raw = new ImageData(cut.width, cut.height);
    cut.gray.forEach((v, i) => raw.data.set([v, v, v, 255], i * 4));
    const small = document.createElement('canvas');
    small.width = cut.width;
    small.height = cut.height;
    small.getContext('2d').putImageData(raw, 0, 0);
    const zoom = CAP_HEIGHT / cut.cap, big = document.createElement('canvas');
    big.width = Math.round(cut.width * zoom);
    big.height = Math.round(cut.height * zoom);
    const ctx = big.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, big.width, big.height);
    await worker.setParameters(cut.single ? LETTER : LINE);
    const { data } = await worker.recognize(big);
    const text = data.words.map(w => w.text).join('');
    results.push(text ? { text, confidence: data.confidence } : null);
  }
  return results;
}
