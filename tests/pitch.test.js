import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNINGS, cents, detectPitch, frequency, nearest, noteName, octave, range } from '../js/pitch.js';

// Corda pizzicata: armoniche decrescenti, un po' di rumore; "cut" toglie i bassi come il microfono di un tablet.
function pluck(hz, rate, size, { cut = 0, noise = 0.01, level = 0.2 } = {}) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  return Float32Array.from({ length: size }, (_, i) => {
    let v = 0;
    for (let h = 1; h <= 10 && h * hz < rate / 2; h++) {
      const f = h * hz, gain = cut ? 1 / (1 + (cut / f) ** 4) : 1;
      v += gain / h ** 1.1 * Math.sin(2 * Math.PI * f * i / rate + h) * Math.exp(-i / rate * h * 0.8);
    }
    return level * v + noise * rnd();
  });
}

test('riconosce ogni corda, anche scordata, entro 2 centesimi di semitono', () => {
  for (const [name, strings] of Object.entries(TUNINGS)) for (const rate of [44100, 48000]) for (const midi of strings) for (const off of [-180, -37, 0, 12, 90]) {
    const hz = frequency(midi) * 2 ** (off / 1200);
    const got = detectPitch(pluck(hz, rate, 8192), rate, range(strings));
    assert.ok(got && Math.abs(1200 * Math.log2(got / hz)) < 2, `${name} ${noteName(midi)}${octave(midi)} ${off} a ${rate}: ${got} invece di ${hz}`);
  }
});

test('Si grave del basso da un microfono che taglia sotto i 120 Hz', () => {
  for (const midi of [23, 28, 33]) {
    const got = detectPitch(pluck(frequency(midi), 48000, 8192, { cut: 120 }), 48000, range(TUNINGS.bass5));
    assert.ok(got && Math.abs(cents(got, midi)) < 3, `${noteName(midi)}: ${got}`);
  }
});

test('silenzio e rumore non danno una nota', () => {
  assert.equal(detectPitch(new Float32Array(8192), 48000, range(TUNINGS.guitar6)), null);
  assert.equal(detectPitch(pluck(110, 48000, 8192, { level: 0, noise: 0.3 }), 48000, range(TUNINGS.guitar6)), null);
});

test('accordature standard e corda più vicina', () => {
  const names = s => TUNINGS[s].map(m => noteName(m) + octave(m)).join(' ');
  assert.equal(names('guitar6'), 'E2 A2 D3 G3 B3 E4');
  assert.equal(names('bass5'), 'B0 E1 A1 D2 G2');
  assert.equal(names('bass6'), 'B0 E1 A1 D2 G2 C3');
  assert.equal(nearest(104, TUNINGS.guitar6), 45);
  assert.ok(Math.abs(frequency(23) - 30.868) < 0.001);
});
