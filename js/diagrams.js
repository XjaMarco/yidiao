// Disegni SVG: tasti da premere e posizione sulla chitarra.
import { chordNotes, guitarShape, pianoKeys } from './chords.js';

const INK = '#18181b', NOTE = '#ff9a5c', BASS = '#c4b5fd';
const BLACK_AFTER = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 }; // tasto nero -> tasto bianco alla sua sinistra
const WHITE = [0, 2, 4, 5, 7, 9, 11];

export function pianoSvg(chord) {
  const keys = pianoKeys(chord), pressed = new Map(keys.map(k => [k.key, k]));
  // La tastiera disegnata va da un Do o Fa a un Mi o Si, quanto basta per i tasti da premere.
  const min = keys[0].key, max = keys.at(-1).key;
  const first = min - (min % 12 >= 5 ? min % 12 - 5 : min % 12);
  const last = Math.max(first + 11, max + ((max % 12 <= 4 ? 4 : 11) - max % 12));
  const w = 26, h = 118, bw = 17, bh = 72;
  const skipped = Math.floor(first / 12) * 7 + WHITE.indexOf(first % 12);
  let whites = '', blacks = '', labels = '';
  for (let key = first; key <= last; key++) {
    const o = Math.floor(key / 12), semitone = key % 12;
    const on = pressed.get(key), white = WHITE.indexOf(semitone);
    const fill = on ? (on.role === 'bass' ? BASS : NOTE) : white >= 0 ? '#fff' : INK;
    const x = white >= 0 ? (o * 7 + white - skipped) * w : (o * 7 + BLACK_AFTER[semitone] + 1 - skipped) * w - bw / 2;
    const rect = `<rect x="${x + 1}" y="1" width="${white >= 0 ? w : bw}" height="${white >= 0 ? h : bh}" rx="2" fill="${fill}" stroke="${INK}"/>`;
    if (white >= 0) whites += rect; else blacks += rect;
    if (on) labels += `<text x="${x + 1 + (white >= 0 ? w : bw) / 2}" y="${white >= 0 ? h - 8 : bh - 7}">${on.name}</text>`;
  }
  const width = (whites.split('<rect').length - 1) * w + 2;
  return `<svg viewBox="0 0 ${width} ${h + 2}" role="img" aria-label="Tasti: ${keys.map(k => k.name).join(', ')}" style="max-width:${width * 1.3}px">
    ${whites}${blacks}<g font-size="12" font-weight="700" text-anchor="middle" fill="${INK}">${labels}</g></svg>`;
}

export function guitarSvg(chord) {
  const { frets } = guitarShape(chord);
  const { notes, bass } = chordNotes(chord);
  const names = new Map([...notes, ...(bass ? [bass] : [])].map(n => [n.pitch, n.name]));
  const pressed = frets.filter(f => f), low = Math.min(...pressed), high = Math.max(...pressed, 0);
  const base = high <= 4 ? 1 : low, rows = Math.max(4, high - base + 1);
  const gap = 24, left = 34, top = 24, step = 28, right = left + gap * 5, bottom = top + rows * step;
  const x = s => left + s * gap, y = f => top + (f - base + 0.5) * step;
  let out = '';
  for (let s = 0; s < 6; s++) out += `<line x1="${x(s)}" x2="${x(s)}" y1="${top}" y2="${bottom}"/>`;
  for (let r = 0; r <= rows; r++) out += `<line x1="${left}" x2="${right}" y1="${top + r * step}" y2="${top + r * step}"${r === 0 && base === 1 ? ' stroke-width="5"' : ''}/>`;

  // Barré: stesso tasto più basso su più corde, con nessuna corda vuota in mezzo.
  const from = frets.indexOf(low), to = frets.lastIndexOf(low);
  const barre = pressed.length > 4 || (to - from >= 3 && pressed.length > 3);
  if (barre && to > from && frets.slice(from, to + 1).every(f => f === null || f >= low))
    out += `<line x1="${x(from)}" x2="${x(to)}" y1="${y(low)}" y2="${y(low)}" stroke-width="17" stroke-linecap="round"/>`;

  let text = base > 1 ? `<text x="${left - 14}" y="${y(base) + 4}" text-anchor="end">${base}</text>` : '';
  const OPEN = [4, 9, 2, 7, 11, 4];
  let spoken = [];
  frets.forEach((f, s) => {
    if (f) out += `<circle cx="${x(s)}" cy="${y(f)}" r="8.5" fill="${INK}" stroke="none"/>`;
    else if (f === 0) out += `<circle cx="${x(s)}" cy="${top - 12}" r="5" fill="none"/>`;
    else out += `<path d="M${x(s) - 4.5} ${top - 16.5}l9 9m0-9l-9 9"/>`;
    if (f !== null) text += `<text x="${x(s)}" y="${bottom + 17}">${names.get((OPEN[s] + f) % 12)}</text>`;
    spoken.push(f === null ? 'muta' : f === 0 ? 'vuota' : `tasto ${f}`);
  });
  return `<svg viewBox="0 0 ${right + 22} ${bottom + 24}" role="img" aria-label="Dalla corda più grave: ${spoken.join(', ')}" style="max-width:${(right + 22) * 1.3}px">
    <g stroke="${INK}" stroke-width="1.5" fill="none">${out}</g><g font-size="12" font-weight="700" text-anchor="middle" fill="${INK}">${text}</g></svg>`;
}
