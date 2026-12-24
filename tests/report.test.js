import test from 'node:test';
import assert from 'node:assert/strict';
import { readingJson, reportFields, reportUrl } from '../js/report.js';

const box = { x0: 10.4, y0: 20, x1: 30, y1: 40.6 };
const report = {
  name: 'Inno', from: 'C', to: 'D', lang: 'it', note: '  manca l\'ultima riga ',
  items: [
    { kind: 'chord', text: 'C', confidence: 90, box },
    { kind: 'chord', text: 'A/C#', confidence: 40, box },
    { kind: 'chord', text: '', confidence: 0, box },
    { kind: 'key', text: 'C', confidence: 80, box },
  ],
  words: [{ text: 'C', confidence: 90 }], size: { width: 1280, height: 1600, zoom: 1.5 },
};

test('campi della segnalazione', () => {
  const fields = Object.fromEntries(reportFields(report));
  assert.equal(fields._subject, '易调 – lettura sbagliata: Inno');
  assert.equal(fields._captcha, 'false');
  assert.equal(fields['Tonalità'], 'C → D');
  assert.equal(fields['Accordi letti'], '3 (2 da controllare)');
  assert.equal(fields.Elenco, 'C A/C#? ??');
  assert.equal(fields.Nota, "manca l'ultima riga");
  assert.equal(Object.fromEntries(reportFields({ ...report, from: null, note: '', items: [] })).Nota, '–');
});

test('lettura allegata e indirizzo', () => {
  const data = JSON.parse(readingJson(report));
  assert.deepEqual(data.items[0], { kind: 'chord', text: 'C', confidence: 90, box: { x0: 10, y0: 20, x1: 30, y1: 41 } });
  assert.deepEqual(data.words, report.words);
  assert.equal(data.size.zoom, 1.5);
  assert.equal(reportUrl('abc123'), 'https://formsubmit.co/ajax/abc123');
});
