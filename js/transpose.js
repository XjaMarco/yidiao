// Teoria musicale: nessuna dipendenza dal browser.
const LETTERS = 'CDEFGAB';
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

const NOTE = '[A-G][#b]?';
const QUALITY =
  '(?:maj|min|dim|aug|add|sus|M|m|\\+|-|°|ø|[#b](?=\\d)|2|4|5|6|7|9|11|13|\\((?:maj|add|sus|[#b])?\\d+\\))*';
const CHORD = new RegExp(`^(${NOTE})(${QUALITY})(?:/(${NOTE}))?$`);

const mod = (n, m) => ((n % m) + m) % m;

export function noteOf(name) {
  const letter = LETTERS.indexOf(name[0]);
  const acc = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return { letter, pitch: NATURAL[letter] + acc };
}

/** @returns {{root:string, quality:string, bass:string|null}|null} */
export function parseChord(text) {
  const m = CHORD.exec(text.trim());
  return m ? { root: m[1], quality: m[2], bass: m[3] ?? null } : null;
}

function transposeNote(name, from, to) {
  const n = noteOf(name), a = noteOf(from), b = noteOf(to);
  return spell(n.letter + b.letter - a.letter, n.pitch + b.pitch - a.pitch);
}

/** Nome di una nota data la lettera voluta; doppie alterazioni semplificate. */
export function spell(letterIndex, pitchIndex) {
  const letter = mod(letterIndex, 7), pitch = mod(pitchIndex, 12);
  // Distanza con segno dalla lettera naturale, in -6..5.
  const acc = mod(pitch - NATURAL[letter] + 6, 12) - 6;
  if (Math.abs(acc) > 1) return (acc > 0 ? SHARP : FLAT)[pitch];
  return LETTERS[letter] + (acc === 1 ? '#' : acc === -1 ? 'b' : '');
}

/** Traspone per intervallo; un testo che non è un accordo torna invariato. */
export function transposeChord(text, from, to) {
  const c = parseChord(text);
  if (!c) return text;
  const bass = c.bass ? '/' + transposeNote(c.bass, from, to) : '';
  return transposeNote(c.root, from, to) + c.quality + bass;
}

export function shiftKey(key, semitones) {
  return KEYS[mod(noteOf(key).pitch + semitones, 12)];
}
