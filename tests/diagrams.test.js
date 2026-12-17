import test from 'node:test';
import assert from 'node:assert/strict';
import { guitarSvg, pianoSvg } from '../js/diagrams.js';

test('ogni accordo si disegna, con tutti i tasti premuti visibili', () => {
  for (const r of ['C', 'C#', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'Bb', 'B']) for (const q of ['', 'm7', 'maj7', 'sus4', '9', 'm11', '13', '/D', 'm7/A']) {
    const piano = pianoSvg(r + q), guitar = guitarSvg(r + q);
    assert.ok(!/NaN|undefined/.test(piano + guitar), r + q);
    const width = +/viewBox="0 0 ([\d.]+)/.exec(piano)[1];
    const xs = [...piano.matchAll(/<rect x="([-\d.]+)" y="1" width="([\d.]+)"/g)];
    for (const [, x, w] of xs) assert.ok(+x >= 0 && +x + +w <= width, `${r + q}: tasto fuori dal disegno`);
    assert.equal(piano.split('<text').length, piano.split(/fill="#(?:ff9a5c|c4b5fd)"/).length, r + q);
  }
});
