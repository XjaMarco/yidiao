import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChord, transposeChord, shiftKey, KEYS } from '../js/transpose.js';

const t = (chord, from, to) => transposeChord(chord, from, to);

test('G -> F su tutti gli accordi dello spartito di esempio', () => {
  const src = ['G','Am7','D7','D/F#','Em','Cmaj7','Dsus4','C','A/C#','C/E','Am7/G','D7/F#','C/D','D'];
  const exp = ['F','Gm7','C7','C/E','Dm','Bbmaj7','Csus4','Bb','G/B','Bb/D','Gm7/F','C7/E','Bb/C','C'];
  assert.deepEqual(src.map(c => t(c, 'G', 'F')), exp);
});

test('ortografia secondo la tonalità', () => {
  assert.equal(t('C', 'G', 'A'), 'D');
  assert.equal(t('D/F#', 'G', 'Ab'), 'Eb/G');
  assert.equal(t('D/F#', 'G', 'E'), 'B/D#');
  assert.equal(t('Bb', 'F', 'G'), 'C');
});

test('doppie alterazioni semplificate', () => {
  assert.equal(t('D#', 'C', 'E'), 'G');   // F## -> G
  assert.equal(t('Gb', 'C', 'Ab'), 'D');  // Ebb -> D
});

test('stessa tonalità lascia tutto invariato', () => {
  assert.equal(t('F#m7b5', 'G', 'G'), 'F#m7b5');
});

test('andata e ritorno in tutte le tonalità', () => {
  for (const k of KEYS) for (const c of ['G','Am7','D/F#','Cmaj7','Bm7b5'])
    assert.equal(t(t(c, 'G', k), k, 'G'), c, `${c} via ${k}`);
});

test('tipi di accordo riconosciuti', () => {
  for (const c of ['Gdim','Gdim7','Gaug','G+','G6','G9','Gadd9','Gsus2','G7sus4','F#m7b5','Bbmaj9','Cm(maj7)','G7#9','C#m','Em7/B'])
    assert.ok(parseChord(c), c);
});

test('testo che non è un accordo rifiutato', () => {
  for (const c of ['','1','H7','Chorus','Bridge','G4x','Dal','Am7/','6 7'])
    assert.equal(parseChord(c), null, c);
});

test('shiftKey scorre i semitoni in tondo', () => {
  assert.equal(shiftKey('G', 1), 'Ab');
  assert.equal(shiftKey('G', -2), 'F');
  assert.equal(shiftKey('B', 1), 'C');
  assert.equal(shiftKey('C', -1), 'B');
  assert.equal(shiftKey('C#', 1), 'D');
});
