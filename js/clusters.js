// Seconda lettura: sulle righe di accordi già trovate isola ogni gruppo di segni,
// riconosce dalla forma ♭ e ♯ in apice (che l'OCR confonde) e fa rileggere il resto.
import { parseChord } from './transpose.js';
import { CHORD_LIKE, normalizeChord, restoreSlash, DIRECTION, REPEAT_MARK } from './detect.js';

export const DOUBT = 60; // sotto questa confidenza la lettura va controllata

function chordRows(items) {
  const rows = [];
  for (const item of items.filter(i => i.kind === 'chord').toSorted((a, b) => a.baseline - b.baseline)) {
    const cap = item.baseline - item.capTop;
    const row = rows.at(-1);
    if (row && item.baseline - row.baseline < cap * 0.3) row.items.push(item);
    else rows.push({ capTop: item.capTop, baseline: item.baseline, items: [item] });
  }
  return rows;
}

// Macchie d'inchiostro connesse in una fascia orizzontale.
function components({ gray, width }, top, bottom, threshold) {
  const h = bottom - top, seen = new Uint8Array(width * h), result = [];
  const ink = i => gray[i + top * width] < threshold;
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !ink(start)) continue;
    const c = { x0: width, y0: bottom, x1: 0, y1: 0 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % width, y = (i - x) / width;
      c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x + 1);
      c.y0 = Math.min(c.y0, y + top); c.y1 = Math.max(c.y1, y + top + 1);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= h) continue;
        const n = ny * width + nx;
        if (!seen[n] && ink(n)) { seen[n] = 1; stack.push(n); }
      }
    }
    result.push(c);
  }
  return result;
}

// In cima al ♭ c'è solo l'asta, a sinistra; in cima al ♯ ce ne sono due.
function accidentalType({ gray, width }, c, threshold) {
  let sum = 0, n = 0;
  for (let y = c.y0; y < c.y0 + (c.y1 - c.y0) * 0.25; y++)
    for (let x = c.x0; x < c.x1; x++) if (gray[y * width + x] < threshold) { sum += x + 0.5 - c.x0; n++; }
  return sum / n / (c.x1 - c.x0) < 0.3 ? 'b' : '#';
}

const union = (a, b) => ({
  x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
});

/** Gruppi di segni (un accordo ciascuno) sulle righe di accordi. */
export function findClusters(page, items) {
  const { gray, width, height } = page, clusters = [];
  for (const { capTop, baseline } of chordRows(items)) {
    const cap = baseline - capTop;
    const top = Math.max(0, Math.round(capTop - cap * 1.2));
    const bottom = Math.min(height, Math.round(baseline + cap * 0.7));
    const band = gray.slice(top * width, bottom * width).sort();
    const paper = band[band.length >> 1], contrast = paper - band[0];
    if (contrast < 40) continue;
    const threshold = paper - contrast * 0.4;

    const parts = [];
    const comps = components(page, top, bottom, threshold).filter(c =>
      c.y0 > top && c.y1 < bottom // linee che escono dalla fascia: stanghette, parentesi quadre
      && c.y1 - c.y0 < cap * 1.8 && c.x1 - c.x0 < cap * 4
      && c.y0 < baseline - cap * 0.15 && c.y1 > capTop + cap * 0.05
      && (c.x1 - c.x0) * (c.y1 - c.y0) > cap * cap * 0.01);
    for (const c of comps.sort((a, b) => a.x0 - b.x0)) {
      const raised = c.y0 < capTop - cap * 0.3 && c.y1 < baseline - cap * 0.05 && c.y1 - c.y0 > cap * 0.6;
      const last = parts.at(-1);
      // Il puntino di "j" sta sopra la sua asta: è lo stesso segno.
      if (!raised && last && !last.raised && c.x0 < last.x1 - (c.x1 - c.x0) * 0.5) Object.assign(last, union(last, c));
      else parts.push({ ...c, raised });
    }

    let current = null;
    for (const p of parts) {
      if (current && p.x0 - current.box.x1 < cap * 0.55) {
        current.parts.push(p);
        current.box = union(current.box, p);
      } else clusters.push(current = { box: union(p, p), parts: [p], capTop, baseline });
    }
    for (const c of clusters) c.accidentals ??= c.parts.flatMap((p, i) =>
      p.raised && i > 0 ? [{ ...p, onBass: p.x0 - c.box.x0 > cap * 1.4, type: accidentalType(page, p, threshold) }] : []);
  }
  return clusters.filter(c => {
    const cap = c.baseline - c.capTop;
    return c.box.x1 - c.box.x0 > cap * 0.45
      && c.parts.some(p => !p.raised && p.y1 - p.y0 > cap * 0.8 && Math.abs(p.y0 - c.capTop) < cap * 0.3);
  });
}

// "[*]": due parentesi alte e strette con un segno piccolo in alto nel mezzo.
function isRepeatMark({ parts, capTop, baseline }) {
  const cap = baseline - capTop, [open, star, close] = parts;
  const bracket = p => p.x1 - p.x0 < cap * 0.45 && p.y1 - p.y0 > cap * 1.15 && p.y1 > baseline;
  return parts.length === 3 && bracket(open) && bracket(close) && star.y1 < baseline - cap * 0.3 && star.y1 - star.y0 < cap * 0.75;
}

/** Ritaglio in scala di grigi del gruppo, senza i segni in apice. */
export function cutCluster({ gray, width, height }, { box, parts, capTop, baseline, accidentals }) {
  const cap = baseline - capTop, pad = Math.round(cap * 0.6);
  const y0 = Math.max(0, Math.round(capTop - cap * 0.35)), y1 = Math.min(height, Math.round(baseline + cap * 0.5));
  const columns = [];
  for (let x = box.x0; x < box.x1; x++)
    if (!accidentals.some(a => x >= a.x0 && x < a.x1)) columns.push(x);
  const w = columns.length + 2 * pad, h = y1 - y0 + 2 * pad;
  const out = new Uint8Array(w * h).fill(255);
  for (let y = y0; y < y1; y++)
    columns.forEach((x, i) => { out[(y - y0 + pad) * w + i + pad] = gray[y * width + x]; });
  return { gray: out, width: w, height: h, cap, single: parts.length - accidentals.length === 1 };
}

/** Rimette nel testo riletto i segni in apice: dopo la fondamentale o dopo il basso. */
export function insertAccidentals(text, accidentals) {
  let root = '', bass = '';
  const [name, low] = text.split('/');
  for (const a of accidentals) if (a.onBass && low) bass = a.type; else root = a.type;
  return name[0] + root + name.slice(1) + (low ? `/${low[0]}${bass}${low.slice(1)}` : '');
}

const LEADING = { 8: 'B', 6: 'G', '€': 'C', '£': 'E' };

function interpret(word, cluster) {
  let text = word?.text.replace(/\s/g, '') ?? '';
  let { parts } = cluster;
  // Parentesi attorno a un gruppo di accordi, non quelle di "m7(6)".
  if (text[0] === '(' && parts.length > 1) { text = text.slice(1); parts = parts.slice(1); }
  if (text.endsWith(')') && !text.includes('(') && parts.length > 1) { text = text.slice(0, -1); parts = parts.slice(0, -1); }
  if (text) text = insertAccidentals(restoreSlash(normalizeChord((LEADING[text[0]] ?? text[0]) + text.slice(1))), cluster.accidentals);
  const ok = parseChord(text) && plausible(text, cluster, cluster.parts.length - parts.length);
  return { text, box: parts.reduce(union), confidence: !parseChord(text) ? 0 : ok ? word.confidence : Math.min(word.confidence, DOUBT - 1) };
}

// Verifica indipendente dall'OCR: sulla carta non devono esserci più segni di quelli letti,
// né un segno in apice rimasto attaccato a una lettera, né note che non si usano.
function plausible(text, { parts, accidentals, capTop, baseline }, outerParens = 0) {
  const cap = baseline - capTop;
  // Le aste sottili si spezzano: tratti a contatto contano come un segno solo.
  const signs = parts.filter((p, i) => !i || p.raised || parts[i - 1].raised || p.x0 - parts[i - 1].x1 > cap * 0.08).length;
  const stuck = parts.some(p => !p.raised && p.y0 < capTop - cap * 0.3);
  return signs - outerParens <= text.length && !stuck
    && !(accidentals.length && /[CF]b|[BE]#/.test(text));
}

const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

// Il riquadro letto per "1= D" può comprendere il tempo 4/4 accanto: si tiene solo la lettera.
function tightenKey(page, item) {
  if (item.text.length > 1) return item;
  const { x0, y0, x1, y1 } = item.box;
  const fit = fitToInk(page, { x0: Math.floor(x0), y0: Math.floor(y0), x1: Math.ceil(x1), y1: Math.ceil(y1) });
  if (!fit) return item;
  const box = { x0: fit.box.x0, y0: fit.capTop, x1: fit.letterEnd, y1: fit.baseline };
  return { ...item, box, capTop: fit.capTop, baseline: fit.baseline };
}

/**
 * Corregge e completa gli accordi trovati sulla pagina.
 * @param only se presente, rilegge solo ciò che cade in quel riquadro
 * @param reread riceve i ritagli e restituisce {text, confidence} o null per ciascuno
 */
export async function refine(page, items, words, reread, only = null) {
  const result = items.map(i => (i.kind === 'key' ? tightenKey(page, i) : i));
  const tasks = [];
  for (const cluster of findClusters(page, items)) {
    if (only && !overlaps(only, cluster.box)) continue;
    const known = items.filter(i => overlaps(i.box, cluster.box));
    if (known.length > 1 || known.some(i => i.kind === 'key')) continue;
    if (!known.length && isRepeatMark(cluster)) continue;
    const parens = known.length ? cluster.parts.filter(p => p.x0 < known[0].box.x0 - 1 || p.x1 > known[0].box.x1 + 1).length : 0;
    const trusted = known.length && plausible(known[0].text, cluster, parens);
    if (trusted && known[0].confidence >= DOUBT && !cluster.accidentals.length) continue;
    // Scritte come "Chorus", "D.C. al Fine" o "[*]" accanto agli accordi.
    if (!known.length && words.some(w => (DIRECTION.test(w.text) || REPEAT_MARK.test(w.text) || /[a-z]{4}/.test(w.text)) && !CHORD_LIKE.test(w.text.replace(/^\W/, '')) && overlaps(w, cluster.box))) continue;
    tasks.push({ cluster, known: known[0], trusted });
  }
  const readings = await reread(tasks.map(t => cutCluster(page, t.cluster)));
  tasks.forEach(({ cluster, known, trusted }, i) => {
    const read = interpret(readings[i], cluster);
    const { capTop, baseline } = cluster;
    if (!known) {
      // Un segno illeggibile si segnala comunque: saltarlo mescolerebbe due tonalità.
      result.push({ kind: 'chord', ...read, capTop, baseline });
    } else if (known.text === read.text) {
      // Due letture indipendenti concordi.
      result[result.indexOf(known)] = { ...known, box: union(known.box, read.box), confidence: trusted ? Math.max(known.confidence, read.confidence, DOUBT) : read.confidence };
    } else if (parseChord(read.text) && (cluster.accidentals.length || !trusted || read.confidence > known.confidence)) {
      result[result.indexOf(known)] = { ...known, ...read, confidence: Math.min(read.confidence, cluster.accidentals.length ? 100 : DOUBT - 1) };
    } else if (!trusted) {
      result[result.indexOf(known)] = { ...known, confidence: Math.min(known.confidence, DOUBT - 1) };
    }
  });
  return result.sort((a, b) => a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0);
}

/** Stringe un riquadro disegnato a mano attorno all'inchiostro. Null se è vuoto. */
export function fitToInk({ gray, width }, box) {
  let min = 255, max = 0;
  for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
    const v = gray[y * width + x];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (max - min < 40) return null;
  const threshold = (min + max) / 2;
  const fit = { x0: Infinity, y0: Infinity, x1: 0, y1: 0 };
  const letter = { y0: Infinity, y1: 0, x1: 0, done: false }; // la prima lettera dà l'altezza
  for (let x = box.x0; x < box.x1; x++) {
    let inked = false;
    for (let y = box.y0; y < box.y1; y++) {
      if (gray[y * width + x] >= threshold) continue;
      inked = true;
      fit.x0 = Math.min(fit.x0, x); fit.x1 = x + 1;
      fit.y0 = Math.min(fit.y0, y); fit.y1 = Math.max(fit.y1, y + 1);
      if (!letter.done) { letter.x1 = x + 1; letter.y0 = Math.min(letter.y0, y); letter.y1 = Math.max(letter.y1, y + 1); }
    }
    if (!inked && letter.y1) letter.done = true;
  }
  return { box: fit, capTop: letter.y0, baseline: letter.y1, letterEnd: letter.x1 };
}
