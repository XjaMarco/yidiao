import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIRECTION, detect, normalizeChord } from '../js/detect.js';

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
    // La prima G della quarta riga sfugge all'OCR di pagina: la recupera clusters.js.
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

test('altri spartiti: tonalità e accordi letti già sulla pagina', () => {
  for (const [name, key, atLeast, keys] of [['campione2', 'F', 24, 1], ['campione3', 'B', 48, 1], ['campione4', 'D', 36, 1]]) {
    const result = detect(load(name), name === 'campione4' ? 1500 : 1810);
    assert.equal(result.key, key, name);
    assert.ok(result.items.filter(i => i.kind === 'chord').length >= atLeast, name);
    // "(B原调)" indica la tonalità originale: non va trasposto.
    assert.equal(result.items.filter(i => i.kind === 'key').length, keys, name);
  }
});

test('indicazioni come "D.C. al Fine" non fanno scartare la riga di accordi', () => {
  // Ultima riga: C D Bm Em Am A/C# D, con "D.C.al.Fine" in fondo e A/C# letto "ACE".
  const last = detect(load('campione5'), 1594).items.filter(i => i.kind === 'chord' && i.box.y0 > 1400);
  assert.deepEqual(last.filter(i => i.confidence >= 60).map(i => i.text), ['C', 'D', 'Bm', 'Em', 'Am', 'D']);
  assert.equal(last.filter(i => i.confidence < 60).length, 1); // A/C#: verrà riletto
  for (const text of ['D.C. al Fine', 'D.S.', 'DC', 'Fine', 'To Coda', 'Coda', 'rit.', '【Chorus】', 'Bridge']) assert.ok(DIRECTION.test(text), text);
  for (const text of ['D', 'Dsus4', 'D/C', 'Dm', 'C', 'Bb', 'Em']) assert.ok(!DIRECTION.test(text), text);
});

test('tempo scritto in alto', () => {
  const tempos = [['campione', 1809], ['campione2', 1810], ['campione3', 1810], ['campione4', 1500]].map(([n, h]) => detect(load(n), h).tempo);
  assert.deepEqual(tempos, [74, 150, 78, null]);
});

test('bemolle in apice letto come lettera, e tonalità scritta "1=bB"', () => {
  const sym = (text, x0, y0 = 50, y1 = 70) => ({ text, x0, x1: x0 + 9, y0, y1 });
  const word = symbols => ({ text: symbols.map(s => s.text).join(''), confidence: 80, x0: symbols[0].x0, x1: symbols.at(-1).x1, y0: Math.min(...symbols.map(s => s.y0)), y1: 70, symbols });
  const { items } = detect([word([sym('B', 20), sym('h', 31, 38, 62), sym('C', 42)])], 1000);
  assert.equal(items[0].text, 'Bb/C');
  assert.equal(detect([word([sym('1', 10), sym('=', 20), sym('b', 30), sym('B', 40)])], 1000).key, 'Bb');
});

test('pagina senza accordi', () => {
  assert.deepEqual(detect([], 1000), { key: null, items: [], tempo: null });
});
