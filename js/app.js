import { KEYS, parseChord, shiftKey, transposeChord } from './transpose.js';
import { detect, normalizeChord } from './detect.js';
import { findGaps, fitToInk } from './gaps.js';
import { recognize, recognizeBoxes } from './ocr.js';
import { fontsReady, grayscale, render } from './render.js';

const $ = id => document.getElementById(id);
const DOUBT = 60; // sotto questa confidenza la lettura va controllata
const MAX_SIDE = 5000;
const BLACK = { Db: 1, Eb: 2, 'F#': 4, Ab: 5, Bb: 6 }; // posizione in tasti bianchi

const ctx = $('canvas').getContext('2d', { willReadFrequently: true });
const state = { source: null, name: '', items: [], from: null, to: null, page: null, run: 0 };
let editing = null;

function say(text, isError = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', isError);
}

// --- Tonalità ---

for (const key of KEYS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = b.dataset.key = key;
  b.className = key in BLACK ? 'black' : 'white';
  if (key in BLACK) b.style.left = `${BLACK[key] / 7 * 100}%`;
  b.onclick = () => setTarget(key);
  $('piano').append(b);
}

function setSourceKey(key) {
  state.from = state.to = key;
  const names = KEYS.includes(key) || !key ? KEYS : [...KEYS, key];
  $('from').replaceChildren(new Option('Scegli', ''), ...names.map(k => new Option(k, k)));
  $('from').value = key ?? '';
  update();
}

function setTarget(key) {
  // Tornando alla tonalità di partenza si conserva la sua grafia (Gb, non F#).
  state.to = key === shiftKey(state.from, 0) ? state.from : key;
  update();
}

$('from').onchange = e => {
  const { to } = state;
  setSourceKey(e.target.value || null);
  for (const i of state.items) if (i.kind === 'key' && state.from) i.text = state.from;
  if (state.from && to) setTarget(shiftKey(to, 0));
};
$('down').onclick = () => setTarget(shiftKey(state.to, -1));
$('up').onclick = () => setTarget(shiftKey(state.to, 1));

// --- Disegno ---

function update() {
  if (!state.source) return;
  const spans = render(ctx, state.source, state.items, state.from, state.to);
  const { width, height } = ctx.canvas;
  $('marks').replaceChildren(...state.items.map(item => {
    const b = document.createElement('button');
    const pad = (item.baseline - item.capTop) * 0.2;
    b.type = 'button';
    b.className = item.confidence < DOUBT ? 'mark doubt' : 'mark';
    const now = state.from ? transposeChord(item.text, state.from, state.to) : item.text;
    b.ariaLabel = b.title = !parseChord(item.text) ? 'Accordo non letto. Scrivilo' : `${item.text}${now === item.text ? '' : ` diventa ${now}`}. Correggi`;
    Object.assign(b.style, percent({
      x0: (spans.get(item) ?? item.box).x0 - pad, y0: item.box.y0 - pad, x1: (spans.get(item) ?? item.box).x1 + pad, y1: item.box.y1 + pad,
    }, width, height));
    b.onclick = () => openEditor(item);
    return b;
  }));
  for (const b of $('piano').children) {
    b.disabled = !state.from;
    b.ariaPressed = String(!!state.to && b.dataset.key === shiftKey(state.to, 0));
    b.classList.toggle('source', !!state.from && b.dataset.key === shiftKey(state.from, 0));
  }
  $('down').disabled = $('up').disabled = !state.from;
}

function percent(b, width, height) {
  return {
    left: `${b.x0 / width * 100}%`, top: `${b.y0 / height * 100}%`,
    width: `${(b.x1 - b.x0) / width * 100}%`, height: `${(b.y1 - b.y0) / height * 100}%`,
  };
}

function summary() {
  const chords = state.items.filter(i => i.kind === 'chord').length;
  const doubts = state.items.filter(i => i.confidence < DOUBT).length;
  if (!chords) return say('Nessun accordo trovato. Usa "Aggiungi accordo" e traccia un riquadro su ciascuno.', true);
  if (!state.from) return say(`${chords} accordi trovati. Scegli la tonalità dello spartito per trasporli.`, true);
  const check = doubts === 1 ? ' Controlla quello in rosa.' : doubts ? ` Controlla i ${doubts} in rosa.` : '';
  say(`${chords} ${chords === 1 ? 'accordo trovato' : 'accordi trovati'}.${check} Toccane uno per correggerlo.`);
}

// --- Apertura ---

async function open(file) {
  if (!file) return;
  const run = ++state.run;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    $('controls').hidden = false;
    return say('Questo file non si apre come immagine. Prova con un JPG o un PNG.', true);
  }
  if (run !== state.run) return;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const source = document.createElement('canvas');
  source.width = ctx.canvas.width = Math.round(bitmap.width * scale);
  source.height = ctx.canvas.height = Math.round(bitmap.height * scale);
  const sctx = source.getContext('2d', { willReadFrequently: true });
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, source.width, source.height);
  sctx.drawImage(bitmap, 0, 0, source.width, source.height);
  Object.assign(state, { source, name: file.name?.replace(/\.[^.]+$/, '') || 'spartito', items: [], page: grayscale(sctx) });
  setDrawing(false);
  $('sheet').style.setProperty('--ratio', source.width / source.height);
  $('empty').hidden = true;
  $('sheet').hidden = $('controls').hidden = false;
  setSourceKey(null);
  busy(true);
  say('Leggo gli accordi…');
  try {
    await fontsReady;
    const words = await recognize(source, p => run === state.run && say(`Leggo gli accordi… ${Math.round(p * 100)}%`));
    const { key, items } = detect(words, source.height);
    const gaps = findGaps(state.page, items);
    const reread = await recognizeBoxes(source, gaps);
    if (run !== state.run) return;
    reread.forEach((word, i) => {
      const fit = fitToInk(state.page, gaps[i]);
      if (!fit) return;
      const text = word ? normalizeChord(word.text) : '';
      // Un segno illeggibile si segnala in rosa: saltarlo mescolerebbe due tonalità.
      items.push({ kind: 'chord', text, confidence: parseChord(text) ? word.confidence : 0, ...fit });
    });
    state.items = items.sort((a, b) => a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0);
    setSourceKey(key);
    summary();
  } catch (err) {
    console.error(err);
    if (run === state.run) say('La lettura automatica non è riuscita. Ricarica la pagina, oppure aggiungi gli accordi a mano.', true);
  } finally {
    if (run === state.run) busy(false);
  }
}

function busy(on) {
  for (const id of ['add', 'share', 'download', 'from']) $(id).disabled = on;
}

$('file').onchange = e => { open(e.target.files[0]); e.target.value = ''; };
addEventListener('paste', e => open([...e.clipboardData.files].find(f => f.type.startsWith('image/'))));
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dragging'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
addEventListener('drop', e => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  open(e.dataTransfer.files[0]);
});

// --- Correzione ---

function openEditor(item) {
  editing = item;
  const { x0, y0, x1, y1 } = item.box;
  const pad = (y1 - y0) * 0.5, crop = $('crop');
  crop.width = x1 - x0 + 2 * pad;
  crop.height = y1 - y0 + 2 * pad;
  crop.getContext('2d').drawImage(state.source, -(x0 - pad), -(y0 - pad));
  $('chord').value = item.text;
  $('editor-error').textContent = '';
  $('editor').showModal();
  $('chord').select();
}

$('editor').querySelector('form').onsubmit = e => {
  const text = normalizeChord($('chord').value.trim());
  if (!parseChord(text)) {
    e.preventDefault();
    $('editor-error').textContent = 'Non sembra un accordo. Esempi validi: G, Am7, D/F#, Bbmaj7.';
    return;
  }
  Object.assign(editing, { text, confidence: 100 });
  if (!state.items.includes(editing)) state.items.push(editing);
  update();
  summary();
};
$('remove').onclick = () => {
  state.items = state.items.filter(i => i !== editing);
  $('editor').close();
  update();
  summary();
};

// --- Aggiunta ---

function setDrawing(on) {
  $('add').ariaPressed = String(on);
  $('marks').classList.toggle('drawing', on);
}

$('add').onclick = () => {
  const on = $('add').ariaPressed !== 'true';
  setDrawing(on);
  if (on) say('Traccia un riquadro attorno all\'accordo.'); else summary();
};

$('marks').onpointerdown = e => {
  if (!$('marks').classList.contains('drawing')) return;
  e.preventDefault();
  const area = $('marks'), { width, height } = ctx.canvas;
  const rect = area.getBoundingClientRect();
  const at = ev => ({
    x: Math.max(0, Math.min(width, Math.round((ev.clientX - rect.left) / rect.width * width))),
    y: Math.max(0, Math.min(height, Math.round((ev.clientY - rect.top) / rect.height * height))),
  });
  const a = at(e);
  const boxTo = b => ({ x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) });
  const ghost = document.createElement('div');
  ghost.className = 'mark new';
  area.append(ghost);
  area.setPointerCapture(e.pointerId);
  area.onpointermove = ev => Object.assign(ghost.style, percent(boxTo(at(ev)), width, height));
  const end = () => { area.onpointermove = area.onpointerup = area.onpointercancel = null; ghost.remove(); };
  area.onpointercancel = end;
  area.onpointerup = async ev => {
    end();
    const fit = fitToInk(state.page, boxTo(at(ev)));
    if (!fit) return say('Qui non c\'è nulla di scritto. Traccia il riquadro attorno all\'accordo.', true);
    setDrawing(false);
    const run = state.run;
    const [word] = await recognizeBoxes(state.source, [fit.box]).catch(() => [null]);
    if (run !== state.run) return;
    openEditor({ kind: 'chord', text: word ? normalizeChord(word.text) : '', confidence: 100, ...fit });
    summary();
  };
};

// --- Salvataggio ---

const toFile = () => new Promise(resolve => ctx.canvas.toBlob(blob => resolve(
  new File([blob], `${state.name}${state.to ? `-${state.to}` : ''}.png`, { type: 'image/png' })), 'image/png'));

$('download').onclick = async () => {
  const file = await toFile();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

// Su iPad la condivisione porta l'immagine in Foto, File o nelle app di spartiti.
const touch = matchMedia('(pointer: coarse)').matches;
$('share').hidden = !(touch && navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
$('share').onclick = async () => {
  try {
    await navigator.share({ files: [await toFile()] });
  } catch (err) {
    if (err.name !== 'AbortError') say('Condivisione non riuscita. Usa "Scarica PNG".', true);
  }
};
