import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, chordName, searchChord } from '../js/library.js';
import { chordNotes, guitarShape } from '../js/chords.js';
import { KEYS } from '../js/transpose.js';

test('ogni accordo della libreria ha note, posizione e nome nelle due lingue', () => {
  for (const g of GROUPS) for (const [q, it, zh] of g.types) {
    assert.ok(g.it && g.zh && it && zh, q);
    for (const k of KEYS) assert.ok(chordNotes(chordName(k, q)) && guitarShape(chordName(k, q)), k + q);
  }
});

test('grafia usuale delle fondamentali', () => {
  assert.deepEqual([chordName('Db', 'm7'), chordName('Db', 'maj7'), chordName('Ab', 'dim'), chordName('Eb', 'm')], ['C#m7', 'Dbmaj7', 'G#dim', 'Ebm']);
});

test('ricerca', () => {
  assert.deepEqual(['am7/g', 'bb', 'F♯m', ' c ', 'xyz', ''].map(searchChord), ['Am7/G', 'Bb', 'F#m', 'C', null, null]);
});
