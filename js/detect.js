// Dalle parole lette dall'OCR agli accordi. Solo regole, nessuna dipendenza dal browser.
import { parseChord } from './transpose.js';

const MIN_CHORD_SHARE = 0.6; // quota minima di caratteri che sono accordi in una riga
const MIN_SHARE_WITH_SURE_CHORD = 0.4; // se nella riga c'è un accordo lungo e ben letto
const MIN_LONE_CONFIDENCE = 70;

export function normalizeChord(text) {
  return text
    .replace(/♯/g, '#').replace(/♭/g, 'b')
    .replace(/^[ceC¢][cC]$/, 'C')
    .replace(/^(?:c?¢|c(?![a-z]))/, 'C').replace(/\/c$/, '/C')
    .replace(/^([A-G])H#?/, '$1#').replace(/\/([A-G])(?:H#?|4)$/, '/$1#')
    .replace(/\/[0oO]$/, '/D')
    .replace(/rn/g, 'm');
}

const height = w => w.y1 - w.y0;
const median = list => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];

function groupRows(words) {
  const rows = [];
  for (const w of words.toSorted((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const center = (w.y0 + w.y1) / 2;
    const row = rows.at(-1);
    if (row && center < row.y1 && center > row.y0) {
      row.words.push(w);
      row.y1 = Math.max(row.y1, Math.min(w.y1, row.y0 + 2 * height(w)));
    } else rows.push({ y0: w.y0, y1: w.y1, words: [w] });
  }
  return rows;
}

function makeItem(kind, text, symbols, confidence) {
  const root = symbols[0];
  return {
    kind, text, confidence,
    box: {
      x0: Math.min(...symbols.map(s => s.x0)), y0: Math.min(...symbols.map(s => s.y0)),
      x1: Math.max(...symbols.map(s => s.x1)), y1: Math.max(...symbols.map(s => s.y1)),
    },
    capTop: root.y0, baseline: root.y1,
  };
}

function findKey(words) {
  for (const w of words) {
    const joined = /^[1Il|]\s*[=:]\s*([A-G][#b♯♭]?)$/.exec(w.text);
    if (joined) {
      const symbols = w.symbols.slice(-joined[1].length);
      return makeItem('key', normalizeChord(joined[1]), symbols, w.confidence);
    }
    if (/^[1Il|]\s*=$/.test(w.text)) {
      const next = words.find(n => n.x0 >= w.x1 && n.x0 - w.x1 < 3 * height(w)
        && Math.abs(n.y0 + n.y1 - w.y0 - w.y1) < 2 * height(w) && /^[A-G][#b♯♭]?$/.test(n.text));
      if (next) return makeItem('key', normalizeChord(next.text), next.symbols, next.confidence);
    }
  }
  return null;
}

// "(G调)" nel titolo: l'OCR inglese legge spesso 6 per G e 8 per B.
function findTitleKey(words, key, pageHeight) {
  if (key.length !== 1) return null;
  for (const w of words) {
    if (w.y0 > pageHeight * 0.2 || w.symbols.length < 3 || w.symbols.length > 5) continue;
    if (!/^[(（].+[)）]$/.test(w.text)) continue;
    const symbol = w.symbols[1];
    if (({ 6: 'G', 8: 'B' }[symbol.text] ?? symbol.text) !== key) continue;
    const item = makeItem('key', key, [symbol], w.confidence);
    return { ...item, bold: true, maxRight: w.symbols[2].x0 };
  }
  return null;
}

export function detect(words, pageHeight) {
  const found = [];
  for (const row of groupRows(words)) {
    let chordChars = 0, chars = 0;
    const items = [];
    for (const w of row.words) {
      const text = normalizeChord(w.text);
      chars += w.text.length;
      if (!parseChord(text)) continue;
      chordChars += w.text.length;
      items.push(makeItem('chord', text, w.symbols, w.confidence));
    }
    const sure = items.some(i => i.text.length > 2 && i.confidence >= 60);
    if (chordChars / chars < (sure ? MIN_SHARE_WITH_SURE_CHORD : MIN_CHORD_SHARE)) continue;
    const lone = items.length === 1 && items[0].text.length === 1;
    if (lone && items[0].confidence < MIN_LONE_CONFIDENCE) continue;
    found.push(...items);
  }

  // Le lettere isolate devono avere l'altezza degli accordi sicuri.
  const sure = found.filter(i => i.text.length > 1).map(i => i.baseline - i.capTop);
  const cap = sure.length ? median(sure) : null;
  const items = found.filter(i => {
    const ratio = cap ? (i.baseline - i.capTop) / cap : 1;
    return ratio > 0.65 && ratio < 1.45;
  });

  const keyItem = findKey(words);
  if (keyItem) {
    items.push(keyItem);
    const title = findTitleKey(words, keyItem.text, pageHeight);
    if (title) items.push(title);
  }
  return { key: keyItem?.text ?? null, items };
}
