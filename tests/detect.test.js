import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detect, normalizeChord } from '../js/detect.js';

const load = n => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url)));
const EXPECTED = [
  'G','Am7','D7',
  'G','D/F#','Em','Am7','Cmaj7',
  'Dsus4','C','A/C#','D7','C/E','D/F#',
  'G','Am7/G','D7/F#','C/D','G','D/F#',
  'Em','Am7','C','C/D','D','G',
];

for (const [name, height] of [['campione', 1809], ['campione-piccolo', 905]]) {
  test(`${name}: tutti gli accordi, nessun falso positivo`, () => {
    const { key, items } = detect(load(name), height);
    const chords = items.filter(i => i.kind === 'chord').map(i => i.text);
    // La prima G della quarta riga sfugge all'OCR di pagina: la recupera gaps.js.
    const expected = EXPECTED.toSpliced(14, 1);
    assert.deepEqual(chords.toSorted(), expected.toSorted());
    assert.equal(key, 'G');
    for (const i of items) assert.ok(i.baseline > i.capTop && i.box.x1 > i.box.x0);
  });
}

test('correzione degli errori tipici di lettura', () => {
  for (const [read, want] of [['A/CH','A/C#'],['c/D','C/D'],['c¢/D','C/D'],['FHm7','F#m7'],['D/F♯','D/F#'],['B♭','Bb'],['D/F4','D/F#'],['Arn7','Am7'],['A/CH#','A/C#'],['Cc','C'],['eC','C'],['Cm','Cm'],['c/o','C/D'],['c/0','C/D'],['Dsus4','Dsus4']])
    assert.equal(normalizeChord(read), want, read);
});

test('una lettura sbagliata non fa scartare la riga', () => {
  const word = (text, x0, confidence = 90) => {
    const symbols = [...text].map((c, i) => ({ text: c, x0: x0 + i * 10, x1: x0 + i * 10 + 9, y0: 50, y1: 70 }));
    return { text, confidence, x0, y0: 50, x1: symbols.at(-1).x1, y1: 70, symbols };
  };
  const { items } = detect([word('Dsus4', 20), word('-', 200, 20), word('A/?%#', 300, 30)], 1000);
  assert.deepEqual(items.map(i => i.text), ['Dsus4']);
});

test('pagina senza accordi', () => {
  assert.deepEqual(detect([], 1000), { key: null, items: [] });
});
