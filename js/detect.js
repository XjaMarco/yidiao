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
    .replace(/^([A-G])(?:[H#][H#t]{0,2}|it?|ii)(?=m|s|\/|$)/, '$1#').replace(/^([A-G])H#?/, '$1#').replace(/\/([A-G])(?:H#?|4)$/, '/$1#')
    .replace(/\/[0oO]$/, '/D')
    .replace(/^([A-G][#b]?m?7?)[Il|]([A-G][#b]?)$/, '$1/$2')
    .replace(/rn/g, 'm').replace(/m(?:[il]1|1[il]|[il]{2})$/, 'm11').replace(/s[uo]s[dA]$/, 'sus4');
}

/** "BbC" -> "Bb/C": due note di fila significano che la barra non è stata letta. */
export const restoreSlash = text => text.replace(/^([A-G][#b]?(?:m7?|7)?)([A-G][#b]?)$/, '$1/$2');

// ♭ e ♯ in apice vengono letti come "h", "P", "}"...: conta la posizione, non la lettera.
function readRaised(word) {
  const [root] = word.symbols;
  if (!root) return word.text;
  const cap = root.y1 - root.y0;
  let anyRaised = false;
  const text = word.symbols.map((s, i) => {
    const raised = i > 0 && s.y0 < root.y0 - cap * 0.3 && s.y1 < root.y1 - cap * 0.05;
    anyRaised ||= raised;
    return !raised ? s.text : /[#H})\]]/.test(s.text) ? '#' : 'b';
  }).join('');
  return anyRaised ? restoreSlash(text) : text;
}

// "( F#m7  B7 )": parentesi attorno a più accordi, da non confondere con "m7(6)".
function withoutOuterParens(word) {
  let { symbols } = word;
  if (/^\([^)]*$/.test(word.text)) symbols = symbols.slice(1);
  if (/^[^(]*\)$/.test(word.text)) symbols = symbols.slice(0, -1);
  if (symbols === word.symbols || !symbols.length) return word;
  return { ...word, text: symbols.map(s => s.text).join(''), symbols };
}

const height = w => w.y1 - w.y0;
const median = list => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];

// Letto male, ma di certo un accordo: conta per riconoscere la riga, poi verrà riletto.
export const CHORD_LIKE = /^[A-G].{0,3}(?:s[uo]s|maj|dim|aug|add|m\d|\/[A-G])/;

// Indicazioni scritte tra gli accordi ("D.C. al Fine", "【Chorus】"): non contano né a favore né contro la riga.
export const DIRECTION = /^(?:[【[(]?(?:[Cc]horus|[Vv]erse|[Bb]ridge|[Ii]ntro|[Oo]utro|[Ii]nterlude|[Ee]nding|[Tt]ag|[Pp]re-?[Cc]horus)[】\])]?|D\.?\s?[CS]\b.*|D\.[CS]\..*|.*\b(?:Fine|Coda)\b.*|al|rit\.?|rall\.?)$/;

// "[*]" al posto dell'accordo (si ripete la battuta): sta solo nelle righe di accordi, quindi conta a favore.
// Un C letto male può diventare "[", "[7" o "[#": quelli non sono compresi.
export const REPEAT_MARK = /^(?:[[【][^\p{L}\d#♯♭/\]】]{1,2}[\]】]?|[[【]1|[[【][xX×][\]】]|\*[\]】])$/u;

// Un C isolato è spesso letto "(o", "(5", "[e" o "(€]": non fa scartare la riga, e poi viene riletto.
const MAYBE_C = /^[([][^A-G]{0,2}$/;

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
    const joined = /^[1Il|]\s*[=:]\s*([#b♯♭]?)([A-G][#b♯♭]?)$/.exec(w.text);
    if (joined) {
      const [, before, name] = joined; // anche "1=bB", grafia comune negli spartiti cinesi
      const symbols = w.symbols.slice(-(before + name).length);
      return makeItem('key', normalizeChord(name + before), symbols, w.confidence);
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
    // "(G调)" sì, "(B原调)" no: indica la tonalità originale e resta vera.
    if (w.symbols.at(-1).x0 - symbol.x1 > 2.3 * height(symbol)) continue;
    const item = makeItem('key', key, [symbol], w.confidence);
    return { ...item, bold: true, maxRight: w.symbols[2].x0 };
  }
  return null;
}

// "♩=74" in alto: l'OCR legge la nota come J, e o niente.
function findTempo(words, pageHeight) {
  for (const w of words) {
    const m = /^.{0,2}=\s*(\d{2,3})$/.exec(w.text);
    if (m && w.y0 < pageHeight * 0.3 && +m[1] >= 30 && +m[1] <= 250) return +m[1];
  }
  return null;
}

export function detect(words, pageHeight) {
  const found = [];
  for (const row of groupRows(words)) {
    let chordChars = 0, chars = 0;
    const items = [];
    for (const raw of row.words) {
      const w = withoutOuterParens(raw);
      const text = normalizeChord(readRaised(w));
      const mark = REPEAT_MARK.test(raw.text);
      if (DIRECTION.test(w.text) || (!mark && MAYBE_C.test(raw.text))) continue;
      chars += w.text.length;
      if (mark) {
        chordChars += w.text.length;
        continue;
      }
      if (!parseChord(text)) {
        if (CHORD_LIKE.test(text)) chordChars += w.text.length;
        continue;
      }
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
  return { key: keyItem?.text ?? null, items, tempo: findTempo(words, pageHeight) };
}
