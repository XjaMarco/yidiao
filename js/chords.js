// Dall'accordo alle note, ai tasti del pianoforte e alla posizione sulla chitarra.
import { noteOf, parseChord, spell } from './transpose.js';

/** Gradi dell'accordo: [grado, semitoni dalla fondamentale]. */
function degrees(quality) {
  let q = quality.replace(/[()]/g, ' ').replace(/ø/, 'm7b5').replace(/°/, 'dim').replace(/\+/, 'aug').replace(/^-/, 'm').replace(/^min/, 'm');
  const d = new Map([[1, 0], [3, 4], [5, 7]]);
  const take = re => { const m = re.exec(q); if (m) q = q.replace(re, ' '); return m; };

  const major7 = take(/(?:maj|M)(7|9|11|13)/);
  take(/maj|M/);
  const dim = take(/dim(7)?/);
  if (dim) { d.set(3, 3).set(5, 6); if (dim[1]) d.set(7, 9); }
  if (take(/aug/)) d.set(5, 8);
  const sus = take(/sus([24])?/);
  if (sus) { d.delete(3); sus[1] === '2' ? d.set(2, 2) : d.set(4, 5); }
  if (take(/^m/)) d.set(3, 3);
  for (let m; (m = take(/([#b])(5|9|11|13)/));) {
    const base = { 5: 7, 9: 14, 11: 17, 13: 21 }[m[2]] + (m[1] === '#' ? 1 : -1);
    d.set(m[2] === '9' && m[1] === '#' ? 9.5 : +m[2], base); // 9.5: nona aumentata accanto alla terza
  }
  for (let m; (m = take(/add(2|4|9|11|13)/));) addTension(d, +m[1]);
  const extended = major7 ?? take(/(?<!\d)(13|11|9|7)(?!\d)/);
  if (extended) {
    const top = +extended[1];
    d.set(7, major7 ? 11 : 10);
    if (top >= 9 && !d.has(9)) d.set(9, 14);
    if (top === 11) d.set(11, 17);
    if (top === 13) d.set(13, 21);
  }
  for (let m; (m = take(/(13|11|2|4|5|6|7|9)/));) {
    if (m[1] === '6') d.set(6, 9);
    else if (m[1] === '5') { if (!quality.includes('b5')) d.delete(3); }
    else addTension(d, +m[1]);
  }
  return [...d].sort((a, b) => a[0] - b[0]);
}

function addTension(d, n) {
  if (n === 2 || n === 9) d.set(9, 14);
  else if (n === 4 || n === 11) d.set(11, 17);
  else if (n === 13) d.set(13, 21);
}

/** @returns {{notes:{name:string,pitch:number,degree:number,semitones:number}[], bass:{name:string,pitch:number}|null}|null} */
export function chordNotes(text) {
  const chord = parseChord(text);
  if (!chord) return null;
  const root = noteOf(chord.root);
  const order = ([g]) => (g === 6 ? 7.5 : g); // "m7(6)": la sesta è aggiunta in coda
  const notes = degrees(chord.quality).sort((a, b) => order(a) - order(b)).map(([degree, semitones]) => {
    const pitch = (root.pitch + semitones + 12) % 12;
    return { name: spell(root.letter + Math.floor(degree) - 1, pitch), pitch, degree, semitones };
  });
  return { notes, bass: chord.bass ? { name: chord.bass, pitch: (noteOf(chord.bass).pitch + 12) % 12 } : null };
}

/** Tasti da premere contati dal primo Do; il basso dopo la barra è il più vicino sotto la fondamentale. */
export function pianoKeys(text) {
  const { notes, bass } = chordNotes(text);
  const start = bass ? 12 : 0;
  const keys = notes.map(n => ({ key: start + notes[0].pitch + n.semitones, name: n.name, role: n.degree === 1 ? 'root' : 'note' }));
  if (bass) keys.push({ key: start + notes[0].pitch - ((notes[0].pitch - bass.pitch + 11) % 12 + 1), name: bass.name, role: 'bass' });
  return keys.sort((a, b) => a.key - b.key);
}

const OPEN = [4, 9, 14, 19, 23, 28]; // Mi La Re Sol Si Mi, in semitoni

// Posizioni che ogni chitarrista si aspetta; il resto lo trova la ricerca.
const COMMON = {
  C: 'x32010', D: 'xx0232', E: '022100', G: '320003', A: 'x02220', F: '133211',
  Am: 'x02210', Dm: 'xx0231', Em: '022000', C7: 'x32310', D7: 'xx0212', E7: '020100', G7: '320001', A7: 'x02020', B7: 'x21202',
  Am7: 'x02010', Dm7: 'xx0211', Em7: '022030', Cmaj7: 'x32000', Dmaj7: 'xx0222', Fmaj7: 'xx3210', Gmaj7: '320002', Amaj7: 'x02120', Emaj7: '021100',
  Dsus4: 'xx0233', Asus4: 'x02230', Esus4: '022200', Dsus2: 'xx0230', Asus2: 'x02200', Gsus4: '330013', Csus4: 'x33011',
  C6: 'x32210', D6: 'xx0202', E6: '022120', G6: '320000', Dm6: 'xx0201', Em6: '022020', Am6: 'x02212', Caug: 'x32110', Eaug: '032110', D5: 'xx023x',
  Cadd9: 'x32030', E2: '024100', Eadd9: '024100', A2: 'x02420', Aadd9: 'x02420', Em11: '000000', C2: 'x32030', G2: '300203', 'D/F#': '2x0232', 'G/B': 'x20003', 'C/E': '032010', 'C/G': '332010', 'A/C#': 'x42220', 'Am/G': '302210', 'Am7/G': '302010', 'C/D': 'xx0010', 'G/A': 'x00003',
};
// Forme mobili: tasti rispetto a quello della fondamentale, sulla prima corda suonata.
const MOVABLE = {
  '': ['022100', 'x02220'], m: ['022000', 'x02210'], 7: ['020100', 'x02020'], m7: ['020000', 'x02010'],
  maj7: ['x02120', '0x110x'], sus4: ['022200', 'x02230'], sus2: ['x02200', 'xx0230'], '7sus4': ['020200', 'x02030'],
  5: ['022xxx', 'x022xx'],
  9: [[null, 0, -1, 0, 0, 0], '0x0102'], m9: [[null, 0, -2, 0, 0, null], '0x0002'], maj9: [[null, 0, -1, 1, 0, null], '0x1102'],
  m11: [[0, null, 0, 0, -2, null], [null, 0, -2, 0, 0, -2]],
  13: ['0x0122', [null, 0, -1, 0, 2, 2]], maj13: ['0x1122', [null, 0, -1, 1, 2, 2]],
  m7b5: ['x0101x', 'xx0111'], dim7: [[null, 0, 1, -1, 1, null], 'xx0101'], dim: ['x0121x', 'xx0131'],
  aug: [[null, 0, -1, -2, -2, null], [null, null, 0, -1, -1, -2]],
  6: [[0, null, -1, 1, 0, null], 'x02222'], m6: [[0, null, -1, 0, 0, null], [null, 0, -2, -1, -2, 0]],
  add9: [[null, 0, -1, -3, 0, null], [null, null, 0, -1, -2, 0]], 2: [[null, 0, -1, -3, 0, null], [null, null, 0, -1, -2, 0]],
  '7#9': [[null, 0, -1, 0, 1, null], '0x0133'], '7b9': [[null, 0, -1, 0, -1, null], '0x0101'],
};

const parseFrets = s => [...s].map(c => (c === 'x' ? null : +c));

// Dita necessarie: un barré copre tutte le corde premute al tasto più basso.
function countFingers(frets) {
  const pressed = frets.filter(f => f);
  if (!pressed.length) return 0;
  const low = Math.min(...pressed);
  const from = frets.indexOf(low);
  const barre = frets.slice(from).every(f => f === null || f >= low);
  const atLow = pressed.filter(f => f === low).length;
  // L'anulare può coprire da solo le ultime corde, se al tasto più alto (es. C9).
  const high = Math.max(...pressed);
  let run = 0;
  for (let s = 5; high > low && s >= 3 && frets[s] === high; s--) run++;
  return pressed.length - (barre ? atLow - 1 : 0) - Math.max(0, run - 1);
}

const shapeOf = frets => ({ frets, fingers: countFingers(frets) });

function movable(chord, notes) {
  const shapes = (MOVABLE[chord.quality] ?? []).map(s => {
    const base = typeof s === 'string' ? parseFrets(s) : s, string = base.findIndex(f => f !== null);
    let shift = ((notes[0].pitch - OPEN[string]) % 12 + 12) % 12 - base[string];
    if (base.some(f => f !== null && f + shift < 0)) shift += 12;
    return base.map(f => (f === null ? null : f + shift));
  });
  const position = f => Math.min(...f.filter(x => x !== null));
  return shapes.sort((a, b) => position(a) - position(b))[0];
}

function search(notes, bass) {
  const tones = new Set(notes.map(n => n.pitch));
  // Con molte note la quinta si omette, poi la nona sotto la tredicesima e la terza sotto l'undicesima.
  const droppable = notes.filter(n => notes.length > 3 && ((n.degree === 5 && n.semitones === 7)
    || (n.degree === 9 && n.semitones === 14 && notes.some(m => m.degree > 9.5)) || (n.degree === 3 && notes.some(m => m.degree === 11))));
  const low = (bass ?? notes[0]).pitch;
  let best = null;

  const visit = (frets, min, max) => {
    const s = frets.length;
    if (s === 6) {
      const sounding = frets.flatMap((f, i) => (f === null ? [] : [(OPEN[i] + f) % 12]));
      if (sounding.length < Math.min(4, notes.length + 1) || sounding[0] !== low) return;
      const missing = notes.filter(n => !sounding.includes(n.pitch));
      if (missing.some(n => !droppable.includes(n) && !(bass && n.degree === 1 && notes.length > 4))) return;
      const fingers = countFingers(frets);
      if (fingers > 4) return;
      const first = frets.findIndex(f => f !== null);
      const inner = frets.slice(first).filter(f => f === null).length;
      const score = missing.length * 2 + inner * 4 + fingers + (max - min || 0) * 1.5 + (min === 99 ? 0 : min) * 0.9
        - sounding.length * 1.2 - frets.filter(f => f === 0).length * 0.5;
      if (!best || score < best.score) best = { score, frets };
      return;
    }
    const started = frets.some(f => f !== null);
    visit([...frets, null], min, max);
    for (let f = 0; f <= 12; f++) {
      const lo = f ? Math.min(min, f) : min, hi = f ? Math.max(max, f) : max;
      if (f && hi - lo > 3) continue;
      const pitch = (OPEN[s] + f) % 12;
      if (started ? tones.has(pitch) : pitch === low) visit([...frets, f], lo, hi);
    }
  };
  visit([], 99, 0);
  return best?.frets;
}

const cache = new Map();

/** @returns {{frets:(number|null)[], fingers:number}|null} tasti dalla corda più grave; null = muta */
export function guitarShape(text) {
  if (cache.has(text)) return cache.get(text);
  const chord = parseChord(text);
  if (!chord) return null;
  const { notes, bass } = chordNotes(text);
  const frets = COMMON[text] ? parseFrets(COMMON[text])
    : (!bass && movable(chord, notes)) || search(notes, bass);
  const shape = frets ? shapeOf(frets) : null;
  cache.set(text, shape);
  return shape;
}
