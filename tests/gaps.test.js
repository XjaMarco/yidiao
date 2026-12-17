import test from 'node:test';
import assert from 'node:assert/strict';
import { findGaps } from '../js/gaps.js';

function page(width, height, rects) {
  const gray = new Uint8Array(width * height).fill(250);
  for (const [x0, y0, x1, y1] of rects)
    for (let y = y0; y < y1; y++) gray.fill(20, y * width + x0, y * width + x1);
  return { gray, width, height };
}
const chord = (x0, x1) => ({ kind: 'chord', box: { x0, y0: 50, x1, y1: 70 }, capTop: 50, baseline: 70 });

test('trova il segno non letto sulla riga degli accordi', () => {
  const p = page(400, 120, [[20, 50, 34, 70], [200, 50, 240, 70]]);
  const gaps = findGaps(p, [chord(200, 240)]);
  assert.equal(gaps.length, 1);
  assert.deepEqual(gaps[0], { x0: 20, y0: 50, x1: 34, y1: 70 });
});

test('ignora stanghette, linee e testo di altra altezza', () => {
  const p = page(400, 120, [[20, 20, 23, 110], [60, 60, 120, 62], [140, 42, 170, 80], [200, 50, 240, 70]]);
  assert.deepEqual(findGaps(p, [chord(200, 240)]), []);
});

test('senza accordi non cerca nulla', () => {
  assert.deepEqual(findGaps(page(50, 50, []), []), []);
});
