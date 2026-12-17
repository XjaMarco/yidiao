// Altezza di un suono e distanza dalle corde. Nessuna dipendenza dal browser.

/** Corde dalla più grave, come numeri MIDI (La 440 = 69). */
export const TUNINGS = {
  guitar6: [40, 45, 50, 55, 59, 64],
  bass4: [28, 33, 38, 43],
  bass5: [23, 28, 33, 38, 43],
  bass6: [23, 28, 33, 38, 43, 48],
};

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = midi => NAMES[midi % 12];
export const octave = midi => Math.floor(midi / 12) - 1;
export const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
export const cents = (hz, midi) => 1200 * Math.log2(hz / frequency(midi));

/** La corda più vicina al suono. */
export const nearest = (hz, strings) => strings.reduce((a, b) => (Math.abs(cents(hz, b)) < Math.abs(cents(hz, a)) ? b : a));

/** Frequenze da cercare per uno strumento: da una quarta sotto la corda più grave a una quarta sopra la più acuta. */
export const range = strings => [frequency(strings[0] - 5), frequency(strings.at(-1) + 5)];

// Media a gruppi: meno calcoli, e via i fruscii acuti.
function decimate(samples, k) {
  if (k < 2) return samples;
  const out = new Float32Array(Math.floor(samples.length / k));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let j = 0; j < k; j++) sum += samples[i * k + j];
    out[i] = sum / k;
  }
  return out;
}

/**
 * Autocorrelazione normalizzata (McLeod). Cerca il periodo, non la fondamentale:
 * così riconosce il Si grave del basso anche da un microfono che taglia i bassi.
 * @returns {number|null} Hz
 */
export function detectPitch(samples, rate, [min, max]) {
  const k = Math.max(1, Math.floor(rate / (max * 40)));
  const x = decimate(samples, k), fs = rate / k, n = x.length;
  let mean = 0, power = 0;
  for (const v of x) mean += v / n;
  for (let i = 0; i < n; i++) { x[i] -= mean; power += x[i] * x[i]; }
  if (Math.sqrt(power / n) < 0.0015) return null; // silenzio

  const lo = Math.floor(fs / max), hi = Math.min(Math.ceil(fs / min), Math.floor(n / 2));
  const r = new Float64Array(hi + 2);
  for (let lag = 1; lag <= hi + 1; lag++) {
    let ac = 0, energy = 0;
    for (let i = 0; i + lag < n; i++) { ac += x[i] * x[i + lag]; energy += x[i] * x[i] + x[i + lag] * x[i + lag]; }
    r[lag] = energy ? 2 * ac / energy : 0;
  }
  const peaks = [];
  for (let lag = Math.max(2, lo); lag <= hi; lag++) if (r[lag] > 0 && r[lag] >= r[lag - 1] && r[lag] > r[lag + 1]) peaks.push(lag);
  const best = Math.max(0, ...peaks.map(p => r[p]));
  if (best < 0.8) return null; // rumore o più note insieme
  const lag = peaks.find(p => r[p] >= best * 0.93);
  const a = r[lag - 1], b = r[lag], c = r[lag + 1];
  return fs / (lag + (a - c) / (2 * (a - 2 * b + c)));
}
