import test from 'node:test';
import assert from 'node:assert/strict';
import { cutCluster, findClusters, fitToInk, insertAccidentals, refine } from '../js/clusters.js';

// Pagina sintetica: ogni segno è un insieme di rettangoli. Altezza maiuscole 20 px, riga a y 50-70.
function page(...rects) {
  const width = 500, height = 130, gray = new Uint8Array(width * height).fill(250);
  for (const [x0, y0, x1, y1] of rects) for (let y = y0; y < y1; y++) gray.fill(20, y * width + x0, y * width + x1);
  return { gray, width, height };
}
const letter = x => [x, 50, x + 14, 70];
const flat = x => [[x, 38, x + 2, 60], [x + 2, 50, x + 8, 60]];
const sharp = x => [[x + 1, 38, x + 3, 62], [x + 6, 38, x + 8, 62], [x, 44, x + 9, 47], [x, 53, x + 9, 56]];
const item = (text, x0, x1, confidence = 90) => ({ kind: 'chord', text, confidence, box: { x0, y0: 50, x1, y1: 70 }, capTop: 50, baseline: 70 });

test('riconosce dalla forma bemolle e diesis in apice', () => {
  const p = page(letter(20), ...flat(36), letter(200), ...sharp(216), letter(400));
  const clusters = findClusters(p, [item('C', 400, 414)]);
  assert.deepEqual(clusters.map(c => c.accidentals.map(a => a.type).join('')), ['b', '#', '']);
});

test('il ritaglio non contiene il segno in apice', () => {
  const p = page(letter(20), ...flat(36), letter(400));
  const [c] = findClusters(p, [item('C', 400, 414)]);
  const cut = cutCluster(p, c);
  assert.equal(cut.single, true);
  const top = cut.gray.slice(0, cut.width * 18); // sopra la maiuscola: solo bianco
  assert.ok(top.every(v => v > 200));
});

test('segni in apice rimessi su fondamentale o basso', () => {
  assert.equal(insertAccidentals('Bmaj7', [{ type: 'b', onBass: false }]), 'Bbmaj7');
  assert.equal(insertAccidentals('A/C', [{ type: '#', onBass: true }]), 'A/C#');
  assert.equal(insertAccidentals('B/A', [{ type: 'b', onBass: false }, { type: 'b', onBass: true }]), 'Bb/Ab');
});

test('un segno non letto viene riletto, e se resta illeggibile è segnalato', async () => {
  const p = page(letter(20), letter(400));
  const known = [item('C', 400, 414)];
  const found = await refine(p, known, [], async () => [{ text: 'G', confidence: 88 }]);
  assert.deepEqual(found.map(i => [i.text, i.confidence]), [['G', 88], ['C', 90]]);
  const unread = await refine(p, known, [], async () => [null]);
  assert.equal(unread.length, 2);
  assert.equal(unread[0].confidence, 0);
});

test('più segni sulla carta che lettere lette: dubbio, anche se due letture concordano', async () => {
  const p = page(letter(20), letter(40), letter(60), letter(400));
  const [first] = await refine(p, [item('Gm', 20, 74), item('C', 400, 414)], [], async () => [{ text: 'Gm', confidence: 95 }]);
  assert.ok(first.confidence < 60);
});

test('ignora stanghette, linee sotto la riga e parole', async () => {
  const p = page([20, 10, 23, 120], [60, 74, 120, 76], letter(200), letter(216), letter(300), letter(400), letter(416));
  const words = [{ text: '[Chorus]', x0: 195, y0: 48, x1: 235, y1: 72 }, { text: 'D.C.al.Fine', x0: 395, y0: 48, x1: 440, y1: 72 }];
  const result = await refine(p, [item('C', 300, 314)], words, async cuts => cuts.map(() => null));
  assert.deepEqual(result.map(i => i.text), ['C']);
});

test('un segno [*] tra gli accordi non è un accordo da controllare', async () => {
  const p = page(letter(200), letter(300), letter(316));
  const words = [{ text: '[*]', x0: 298, y0: 48, x1: 332, y1: 72 }];
  const result = await refine(p, [item('C', 200, 214)], words, async cuts => cuts.map(() => null));
  assert.deepEqual(result.map(i => i.text), ['C']);
});

test('[*] riconosciuto dalla forma anche se non è stato letto', async () => {
  const marks = body => page(letter(200), [300, 48, 305, 73], body, [321, 48, 326, 73]);
  const read = async p => (await refine(p, [item('C', 200, 214)], [], async cuts => cuts.map(() => null))).length;
  assert.equal(await read(marks([308, 48, 318, 59])), 1);
  assert.equal(await read(marks([308, 50, 318, 70])), 2); // "[C]" invece resta da controllare
});

test('la tonalità non si porta via il tempo scritto accanto', async () => {
  const p = page(letter(20), [44, 38, 60, 54], [44, 60, 60, 82]);
  const key = { kind: 'key', text: 'D', confidence: 90, box: { x0: 18, y0: 36, x1: 62, y1: 84 }, capTop: 36, baseline: 84 };
  const [fixed] = await refine(p, [key], [], async () => []);
  assert.deepEqual([fixed.box, fixed.capTop, fixed.baseline], [{ x0: 20, y0: 50, x1: 34, y1: 70 }, 50, 70]);
});

test('fitToInk stringe il riquadro e scarta quelli vuoti', () => {
  const p = page(letter(20));
  assert.deepEqual(fitToInk(p, { x0: 5, y0: 40, x1: 60, y1: 90 }), { box: { x0: 20, y0: 50, x1: 34, y1: 70 }, capTop: 50, baseline: 70, letterEnd: 34 });
  assert.equal(fitToInk(p, { x0: 100, y0: 40, x1: 160, y1: 90 }), null);
});
