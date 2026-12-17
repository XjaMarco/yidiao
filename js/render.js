import { transposeChord } from './transpose.js';

// Carlito ha le stesse misure di Calibri ed è incluso: stesso risultato su iPad e PC.
const FONT = 'Carlito, Calibri, sans-serif';

export const fontsReady = Promise.all(['16px Carlito', 'bold 16px Carlito'].map(f => document.fonts.load(f)))
  .catch(() => {});

const luminance = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
const css = c => `rgb(${c.map(Math.round).join(' ')})`;

export function grayscale(ctx) {
  const { width, height } = ctx.canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = luminance(data, i * 4);
  return { gray, width, height };
}

// Carta = colore mediano del riquadro, inchiostro = media dei pixel più scuri.
function sampleColors(ctx, { x, y, w, h }) {
  const { data } = ctx.getImageData(x, y, w, h);
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) pixels.push([luminance(data, i), data[i], data[i + 1], data[i + 2]]);
  pixels.sort((a, b) => a[0] - b[0]);
  const dark = pixels.slice(0, Math.max(1, Math.floor(pixels.length * 0.05)));
  const paper = pixels[Math.floor(pixels.length * 0.8)];
  return {
    ink: css([1, 2, 3].map(c => dark.reduce((s, p) => s + p[c], 0) / dark.length)),
    paper: css(paper.slice(1)),
  };
}

function eraseArea(item, canvas) {
  const pad = Math.max(1, Math.round((item.baseline - item.capTop) * 0.12));
  const x = Math.max(0, Math.floor(item.box.x0 - pad)), y = Math.max(0, Math.floor(item.box.y0 - pad));
  return {
    x, y,
    w: Math.max(1, Math.min(canvas.width, Math.ceil(item.box.x1 + pad)) - x),
    h: Math.max(1, Math.min(canvas.height, Math.ceil(item.box.y1 + pad)) - y),
  };
}

function rightLimit(item, items, canvas) {
  const cap = item.baseline - item.capTop;
  let limit = item.maxRight ?? canvas.width;
  for (const o of items) {
    if (o !== item && o.box.x0 > item.box.x0 && o.box.y0 < item.box.y1 && o.box.y1 > item.box.y0)
      limit = Math.min(limit, o.box.x0 - cap * 0.4);
  }
  return limit;
}

/** Disegna lo spartito con gli accordi trasposti. Chi non cambia resta com'è.
 * @returns {Map<object, {x0:number, x1:number}>} ingombro dei nomi riscritti */
export function render(ctx, image, items, from, to) {
  ctx.drawImage(image, 0, 0);
  const spans = new Map();
  if (!from || !to) return spans;
  const changes = items
    .map(item => ({ item, text: transposeChord(item.text, from, to) }))
    .filter(c => c.text !== c.item.text)
    .map(c => {
      const area = eraseArea(c.item, ctx.canvas);
      return { ...c, area, ...sampleColors(ctx, area) };
    });
  for (const { area, paper } of changes) {
    ctx.fillStyle = paper;
    ctx.fillRect(area.x, area.y, area.w, area.h);
  }
  ctx.textBaseline = 'alphabetic';
  for (const { item, text, ink } of changes) {
    const weight = item.bold ? 'bold' : 'normal';
    ctx.font = `${weight} 100px ${FONT}`;
    const size = 100 * (item.baseline - item.capTop) / ctx.measureText('E').actualBoundingBoxAscent;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = ink;
    // "1= G" ha il tempo subito a destra: un nome più largo si allarga da entrambi i lati.
    const width = ctx.measureText(text).width;
    const extra = width - (item.box.x1 - item.box.x0);
    const x = item.box.x0 - (item.kind === 'key' && !item.maxRight ? Math.max(0, extra / 2) : 0);
    const room = Math.max(size * 0.4, rightLimit(item, items, ctx.canvas) - x);
    ctx.fillText(text, x, item.baseline, room);
    spans.set(item, { x0: x, x1: x + Math.min(width, room) });
  }
  return spans;
}
