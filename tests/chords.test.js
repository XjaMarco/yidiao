import test from 'node:test';
import assert from 'node:assert/strict';
import { chordNotes, guitarShape, pianoKeys } from '../js/chords.js';

const names = c => chordNotes(c).notes.map(n => n.name).join(' ');
const frets = c => guitarShape(c).frets.map(f => f ?? 'x').join(' ');

test('note degli accordi, con la grafia giusta', () => {
  const cases = {
    C: 'C E G', Am7: 'A C E G', Bbmaj7: 'Bb D F A', 'D#m7': 'D# F# A# C#', 'F#sus4': 'F# B C#',
    Gdim: 'G Bb Db', Caug: 'C E G#', 'F#m7b5': 'F# A C E', E2: 'E G# B F#', Dsus2: 'D E A',
    G9: 'G B D F A', Cadd9: 'C E G D', A13: 'A C# E G B F#', Em11: 'E G B D F# A', 'Cm(maj7)': 'C Eb G B',
    Bdim7: 'B D F Ab', G5: 'G D', C6: 'C E G A', 'D#m7(6)': 'D# F# A# C# B#', G7sus4: 'G C D F', 'C#m9': 'C# E G# B D#',
  };
  for (const [c, want] of Object.entries(cases)) assert.equal(names(c), want, c);
});

test('il basso dopo la barra', () => {
  assert.equal(chordNotes('D/F#').bass.name, 'F#');
  assert.equal(chordNotes('Am7').bass, null);
});

test('posizioni di chitarra comuni', () => {
  const cases = {
    C: 'x 3 2 0 1 0', G: '3 2 0 0 0 3', D: 'x x 0 2 3 2', A: 'x 0 2 2 2 0', E: '0 2 2 1 0 0', Am: 'x 0 2 2 1 0',
    Em: '0 2 2 0 0 0', Dm: 'x x 0 2 3 1', F: '1 3 3 2 1 1', Bb: 'x 1 3 3 3 1', Bm: 'x 2 4 4 3 2', 'F#m': '2 4 4 2 2 2',
    Am7: 'x 0 2 0 1 0', D7: 'x x 0 2 1 2', G7: '3 2 0 0 0 1', C7: 'x 3 2 3 1 0', 'D/F#': '2 x 0 2 3 2', Dsus4: 'x x 0 2 3 3',
    Cmaj7: 'x 3 2 0 0 0', C9: 'x 3 2 3 3 3', G13: '3 x 3 4 5 5', Gm9: '3 x 3 3 3 5', Gdim7: 'x x 5 6 5 6', E5: '0 2 2 x x x', Cm9: 'x 3 1 3 3 x', Bdim7: 'x 2 3 1 3 x', E2: '0 2 4 1 0 0', Ebm: 'x 6 8 8 7 6', Ab: '4 6 6 5 4 4',
  };
  for (const [c, want] of Object.entries(cases)) assert.equal(frets(c), want, c);
});

test('ogni posizione è suonabile e contiene solo note dell\'accordo', () => {
  const OPEN = [4, 9, 2, 7, 11, 4];
  const roots = ['C','C#','Db','D','D#','Eb','E','F','F#','Gb','G','G#','Ab','A','A#','Bb','B'];
  const qualities = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', '7sus4', 'dim', 'dim7', 'aug', 'm7b5', '6', 'm6', '2', 'add9', '9', 'm9', 'maj9', '11', 'm11', '13', '5', 'm7(6)', '7#9', '7b9', 'm(maj7)', 'maj13'];
  const all = roots.flatMap(r => qualities.map(q => r + q)).concat(
    roots.flatMap(r => roots.map(b => `${r}/${b}`)), roots.flatMap(r => roots.map(b => `${r}m7/${b}`)));
  for (const c of all) {
    const { notes, bass } = chordNotes(c), shape = guitarShape(c);
    assert.ok(shape, c);
    const tones = new Set([...notes, ...(bass ? [bass] : [])].map(n => n.pitch));
    const sounding = shape.frets.map((f, s) => f === null ? null : (OPEN[s] + f) % 12).filter(p => p !== null);
    for (const p of sounding) assert.ok(tones.has(p), `${c}: nota estranea`);
    assert.equal(sounding[0], (bass ?? notes[0]).pitch, `${c}: basso`);
    const pressed = shape.frets.filter(f => f);
    assert.ok(Math.max(...pressed, 0) - Math.min(...pressed, 99) <= 4, `${c}: ampiezza`);
    assert.ok(shape.fingers <= 4, `${c}: dita`);
    assert.ok(Math.max(...pressed, 0) <= 12, `${c}: troppo in alto sul manico`);
  }
});

test('tasti del pianoforte: basso sotto l\'accordo, in ordine', () => {
  assert.deepEqual(pianoKeys('C').map(k => k.key), [0, 4, 7]);
  assert.deepEqual(pianoKeys('D/F#').map(k => k.key), [6, 14, 18, 21]);
  assert.deepEqual(pianoKeys('B/D#').map(k => k.key), [15, 23, 27, 30]);
  assert.deepEqual(pianoKeys('G9').map(k => k.key), [7, 11, 14, 17, 21]);
});

test('testo che non è un accordo', () => {
  assert.equal(chordNotes('3'), null);
});
