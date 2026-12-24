import { KEYS, parseChord, shiftKey, transposeChord } from './transpose.js';
import { detect, normalizeChord } from './detect.js';
import { chordNotes } from './chords.js';
import { DOUBT, fitToInk, refine } from './clusters.js';
import { guitarSvg, pianoSvg } from './diagrams.js';
import { language, pickLanguage, setLanguage, t } from './i18n.js';
import { initLibrary, renderLibrary } from './library.js';
import { recognize, reread, toReadingSize } from './ocr.js';
import { fontsReady, grayscale, render } from './render.js';
import { initTuner, renderTuner, stopTuner } from './tuner.js';
import { initMetronome, renderMetronome, setSheetTempo } from './metronome.js';
import { REPORT_TO, sendReport } from './report.js';

const $ = id => document.getElementById(id);
const MAX_SIDE = 5000;

const ctx = $('canvas').getContext('2d', { willReadFrequently: true });
const state = { source: null, name: '', items: [], from: null, to: null, reading: null, words: [], run: 0 };
let editing = null;

/**
 * message: voce di i18n.js, oppure [voce, ...dati]; si conserva per ridirla se cambia la lingua.
 * progress: da 0 a 1 durante la lettura.
 */
let said = null;
function say(message, isError = false, progress = null) {
  said = [message].flat();
  $('card').hidden = false;
  $('status').textContent = t(...said);
  $('progress').hidden = progress === null;
  if (progress !== null) $('progress').value = progress;
  $('status').classList.toggle('error', isError);
}

// --- Tonalità ---

for (const key of KEYS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = b.dataset.key = key;
  b.onclick = () => setTarget(key);
  $('keys').append(b);
}

function setSourceKey(key) {
  state.from = state.to = key;
  const names = KEYS.includes(key) || !key ? KEYS : [...KEYS, key];
  $('from').replaceChildren(new Option(t('choose'), ''), ...names.map(k => new Option(k, k)));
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
  for (const b of $('keys').children) {
    b.disabled = !state.from;
    b.ariaPressed = String(!!state.to && b.dataset.key === shiftKey(state.to, 0));
    b.classList.toggle('source', !!state.from && b.dataset.key === shiftKey(state.from, 0));
  }
  $('down').disabled = $('up').disabled = !state.from;
  if (!state.source) return;
  const spans = render(ctx, state.source, state.items, state.from, state.to);
  const { width, height } = ctx.canvas;
  $('marks').replaceChildren(...state.items.map(item => {
    const b = document.createElement('button');
    const pad = (item.baseline - item.capTop) * 0.2;
    b.type = 'button';
    b.className = item.confidence < DOUBT ? 'mark doubt' : 'mark';
    const now = state.from ? transposeChord(item.text, state.from, state.to) : item.text;
    b.ariaLabel = b.title = !parseChord(item.text) ? t('markUnread') : t('mark', item.text, now);
    Object.assign(b.style, percent({
      x0: (spans.get(item) ?? item.box).x0 - pad, y0: item.box.y0 - pad, x1: (spans.get(item) ?? item.box).x1 + pad, y1: item.box.y1 + pad,
    }, width, height));
    b.onclick = () => openEditor(item);
    return b;
  }));
  updateLists();
}

const shown = item => (state.from && parseChord(item.text) ? transposeChord(item.text, state.from, state.to) : item.text);

function listItem(name, detail, item) {
  const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span');
  b.type = 'button';
  n.textContent = detail;
  b.append(name, n);
  b.onclick = () => openEditor(item);
  li.append(b);
  return li;
}

// Nella barra: gli accordi da controllare e quelli del brano, una volta sola ciascuno.
function updateLists() {
  $('change').textContent = !state.from ? t('noKey') : state.from === state.to ? state.from : `${state.from} → ${state.to}`;
  const doubts = state.items.filter(i => i.confidence < DOUBT);
  $('doubts-box').hidden = !doubts.length;
  $('doubts-count').textContent = doubts.length;
  $('doubts').replaceChildren(...doubts.map(i => listItem(shown(i) || '?', i.kind === 'key' ? t('key') : '', i)));
  const unique = new Map();
  for (const i of state.items) {
    if (i.kind !== 'chord' || !parseChord(i.text)) continue;
    const name = shown(i), seen = unique.get(name);
    if (seen) seen.count++; else unique.set(name, { item: i, count: 1 });
  }
  $('chords').replaceChildren(...[...unique].map(([name, { item, count }]) => listItem(name, `${count}×`, item)));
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
  if (!chords) return say('none', true);
  if (!state.from) return say(['chooseKey', chords], true);
  say(['found', chords, doubts]);
}

// --- Apertura ---

async function open(file) {
  if (!file) return;
  const run = ++state.run;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return say('notImage', true);
  }
  if (run !== state.run) return;
  location.hash = 'spartito';
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const source = document.createElement('canvas');
  source.width = ctx.canvas.width = Math.round(bitmap.width * scale);
  source.height = ctx.canvas.height = Math.round(bitmap.height * scale);
  const sctx = source.getContext('2d', { willReadFrequently: true });
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, source.width, source.height);
  sctx.drawImage(bitmap, 0, 0, source.width, source.height);
  Object.assign(state, { source, name: file.name?.replace(/\.[^.]+$/, '') || t('sheet'), items: [], reading: null, words: [] });
  setDrawing(false);
  setSheetTempo(null);
  $('sheet').style.setProperty('--ratio', source.width / source.height);
  $('empty').hidden = true;
  $('name').textContent = state.name;
  for (const id of ['sheet', 'bar', 'controls', 'lists']) $(id).hidden = false;
  setSourceKey(null);
  busy(true);
  say('reading', false, 0);
  try {
    await fontsReady;
    const { canvas, scale: zoom } = toReadingSize(source);
    const page = grayscale(canvas.getContext('2d'));
    state.reading = { page, zoom };
    const words = await recognize(canvas, p => run === state.run && say('reading', false, p * 0.8));
    state.words = words;
    const { key, items, tempo } = detect(words, canvas.height);
    setSheetTempo(tempo);
    if (run === state.run) say('checking', false, 0.85);
    const refined = await refine(page, items, words, reread);
    if (run !== state.run) return;
    state.items = refined.map(i => scaleItem(i, 1 / zoom));
    setSourceKey(key);
    summary();
  } catch (err) {
    console.error(err);
    if (run === state.run) say('failed', true);
  } finally {
    if (run === state.run) busy(false);
  }
}

function scaleItem(item, k) {
  const { x0, y0, x1, y1 } = item.box;
  return {
    ...item, capTop: item.capTop * k, baseline: item.baseline * k,
    box: { x0: x0 * k, y0: y0 * k, x1: x1 * k, y1: y1 * k },
    ...(item.maxRight && { maxRight: item.maxRight * k }),
  };
}

function busy(on) {
  for (const id of ['add', 'share', 'download', 'from', 'report-open']) $(id).disabled = on;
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

// --- Finestra dell'accordo ---

function drawChord(name) {
  const { notes, bass } = chordNotes(name);
  $('editor-notes').textContent = notes.map(n => n.name).join(' ') + (bass ? t('bass', bass.name) : '');
  $('piano-view').innerHTML = pianoSvg(name);
  $('guitar-view').innerHTML = guitarSvg(name);
}

/** Accordo della libreria: solo da guardare, nulla da correggere. */
function showChord(name) {
  $('editor-title').textContent = name;
  drawChord(name);
  $('diagrams').hidden = false;
  $('fix').hidden = true;
  $('editor').showModal();
  $('close').focus();
}

function openEditor(item) {
  editing = item;
  const readable = !!parseChord(item.text);
  const now = readable && state.from ? transposeChord(item.text, state.from, state.to) : item.text;
  const playable = readable && item.kind === 'chord';

  $('editor-title').textContent = !readable ? t('unread') : item.kind === 'key' ? t('keyTitle', now) : now;
  $('diagrams').hidden = !playable;
  $('editor-notes').textContent = '';
  if (playable) drawChord(now);
  $('fix').hidden = false;

  const { x0, y0, x1, y1 } = item.box;
  const pad = (y1 - y0) * 0.5, crop = $('crop');
  crop.width = x1 - x0 + 2 * pad;
  crop.height = y1 - y0 + 2 * pad;
  crop.getContext('2d').drawImage(state.source, -(x0 - pad), -(y0 - pad));
  $('fix-title').textContent = readable ? t('fix', item.text) : t('write');
  $('fix').open = !readable || item.confidence < DOUBT || !state.items.includes(item);
  $('chord').value = item.text;
  $('save').textContent = t(readable && item.confidence < DOUBT ? 'confirm' : 'save');
  $('editor-error').textContent = '';
  $('editor').showModal();
  if (readable) $('close').focus(); else $('chord').select();
}

$('close').onclick = () => $('editor').close();
$('editor').onclick = e => { if (e.target === $('editor')) $('editor').close(); };

$('editor').querySelector('form').onsubmit = e => {
  const text = normalizeChord($('chord').value.trim());
  if (!parseChord(text)) {
    e.preventDefault();
    $('editor-error').textContent = t('invalid');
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
  if (on) say('draw'); else summary();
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
    if (!state.reading) return;
    const { page, zoom } = state.reading, drawn = boxTo(at(ev));
    const fit = fitToInk(page, {
      x0: Math.floor(drawn.x0 * zoom), y0: Math.floor(drawn.y0 * zoom),
      x1: Math.min(page.width, Math.ceil(drawn.x1 * zoom)), y1: Math.min(page.height, Math.ceil(drawn.y1 * zoom)),
    });
    if (!fit) return say('blank', true);
    setDrawing(false);
    const run = state.run, blank = { kind: 'chord', text: '', confidence: 0, ...fit };
    const [read] = await refine(page, [blank], [], reread, fit.box).catch(() => [blank]);
    if (run !== state.run) return;
    openEditor({ ...scaleItem(read, 1 / zoom), confidence: 100 });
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
// Aperta dalla schermata Home non ha i comandi di Safari: lì si salva con Condividi.
if (!$('share').hidden && (navigator.standalone || matchMedia('(display-mode: standalone)').matches)) $('download').hidden = true;
$('share').onclick = async () => {
  try {
    await navigator.share({ files: [await toFile()] });
  } catch (err) {
    if (err.name !== 'AbortError') say('shareFailed', true);
  }
};

// --- Segnalazione ---

$('report-open').hidden = !REPORT_TO;
$('report-open').onclick = () => {
  $('report-status').textContent = '';
  $('report-status').classList.remove('error');
  $('report-send').disabled = false;
  $('report').showModal();
};
$('report-cancel').onclick = () => $('report').close();
$('report').querySelector('form').onsubmit = async e => {
  e.preventDefault();
  const { name, from, to, items, words, reading } = state;
  $('report-send').disabled = true;
  $('report-status').classList.remove('error');
  $('report-status').textContent = t('reportSending');
  try {
    const size = reading && { width: reading.page.width, height: reading.page.height, zoom: reading.zoom };
    await sendReport({ name, from, to, items, words, size, lang: language(), note: $('report-note').value }, state.source);
    $('report-status').textContent = t('reportSent');
    $('report-note').value = '';
    setTimeout(() => $('report').close(), 1500);
  } catch (err) {
    console.error(err);
    $('report-status').textContent = t('reportFailed');
    $('report-status').classList.add('error');
    $('report-send').disabled = false;
  }
};

// --- Lingua ---

function showLanguage(lang) {
  setLanguage(lang);
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'it';
  $('description').content = t('description');
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.ariaLabel = t(el.dataset.label);
  for (const el of document.querySelectorAll('[data-placeholder]')) el.placeholder = t(el.dataset.placeholder);
  // Il pulsante porta all'altra lingua, quindi è scritto in quella.
  const other = lang === 'zh' ? ['it', 'IT', 'Passa all\'italiano'] : ['zh-CN', '中文', '切换到中文'];
  [$('lang').lang, $('lang').textContent, $('lang').ariaLabel] = other;
  if ($('from').options.length) $('from').options[0].text = t('choose');
  if (said) $('status').textContent = t(...said);
  update();
  renderLibrary();
  renderTuner();
  renderMetronome();
}

// Senza accesso alla memoria del browser la scelta vale solo per questa visita.
const LANG_KEY = 'yidiao-lingua';
const savedLanguage = () => { try { return localStorage.getItem(LANG_KEY); } catch { return null; } };
$('lang').onclick = () => {
  const lang = language() === 'zh' ? 'it' : 'zh';
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* vedi sopra */ }
  showLanguage(lang);
};

// --- Pagine: lo spartito aperto resta com'è mentre si guarda altro ---

const PAGES = { '#accordi': 'chords', '#accordatore': 'tuner', '#metronomo': 'metronome' };
const pageOf = hash => PAGES[hash] ?? 'sheet';

function showPage() {
  const page = pageOf(location.hash);
  document.body.dataset.page = page;
  for (const a of document.querySelectorAll('nav a')) {
    if (pageOf(a.hash) === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (page !== 'tuner') stopTuner();
}
addEventListener('hashchange', showPage);

initLibrary(showChord);
initTuner();
initMetronome();
showPage();
showLanguage(pickLanguage(savedLanguage(), navigator.languages));
setSourceKey(null);
busy(true); // si attivano con il primo spartito
