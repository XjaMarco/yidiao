// Pagina "Metronomo". Continua a suonare anche guardando lo spartito.
import { t } from './i18n.js';

export const MIN_BPM = 30, MAX_BPM = 250;
const AHEAD = 0.12; // secondi di suoni programmati in anticipo: il ritmo resta preciso anche se la pagina è occupata

/** Nome italiano del tempo, quello scritto sugli spartiti. */
export function tempoName(bpm) {
  return [[60, 'Largo'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [168, 'Allegro'], [Infinity, 'Presto']].find(([max]) => bpm < max)[1];
}

export const clampBpm = bpm => Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));

/** Tempo dai tocchi: media degli ultimi intervalli, se regolari. Null finché non basta. */
export function tapTempo(times) {
  const gaps = times.slice(1).map((time, i) => time - times[i]).slice(-4);
  if (!gaps.length) return null;
  const mean = gaps.reduce((a, b) => a + b) / gaps.length;
  return clampBpm(60000 / mean);
}

const $ = id => document.getElementById(id);
let bpm = 80, beats = 4, sheetTempo = null;
let audio = null, timer = 0, next = 0, beat = 0, taps = [], queue = [], frame = 0;

function click(at, accent) {
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.value = accent ? 1760 : 1100;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.55, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(at + 0.06);
}

function schedule() {
  while (next < audio.currentTime + AHEAD) {
    click(next, beats > 1 && beat === 0);
    queue.push({ at: next, beat });
    next += 60 / bpm;
    beat = (beat + 1) % beats;
  }
}

// La luce del battito segue il suono, non il timer.
function light() {
  while (queue.length > 1 && queue[1].at <= audio.currentTime) queue.shift();
  const now = queue[0]?.at <= audio.currentTime ? queue[0].beat : -1;
  [...$('beats').children].forEach((dot, i) => dot.classList.toggle('on', i === now));
  frame = requestAnimationFrame(light);
}

function start() {
  if (navigator.audioSession) navigator.audioSession.type = 'playback'; // su iPhone suona anche col silenzioso
  audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
  audio.resume();
  next = audio.currentTime + 0.06;
  beat = 0;
  queue = [];
  timer = setInterval(schedule, 25);
  schedule();
  frame = requestAnimationFrame(light);
  show();
}

export function stopMetronome() {
  if (!timer) return;
  clearInterval(timer);
  cancelAnimationFrame(frame);
  timer = 0;
  show();
}

function setBpm(value) {
  bpm = clampBpm(value);
  show();
}

function show() {
  const running = !!timer;
  $('bpm').textContent = bpm;
  $('bpm-range').value = bpm;
  $('tempo-name').textContent = tempoName(bpm);
  $('play-text').textContent = t(running ? 'stop' : 'start');
  $('play').classList.toggle('playing', running);
  $('play-icon').setAttribute('d', running ? 'M6 6h12v12H6Z' : 'M7 4v16l13-8Z');
  document.body.classList.toggle('ticking', running);
  for (const b of $('meters').children) b.ariaPressed = String(+b.dataset.beats === beats);
  if ($('beats').children.length !== beats) $('beats').replaceChildren(...Array.from({ length: beats }, (_, i) => Object.assign(document.createElement('span'), { className: i || beats === 1 ? 'dot' : 'dot first' })));
  if (!running) for (const dot of $('beats').children) dot.classList.remove('on');
  $('sheet-tempo').hidden = !sheetTempo;
  $('sheet-tempo-text').textContent = sheetTempo ? t('sheetTempo', sheetTempo) : '';
}

/** Tempo letto sullo spartito aperto, o null. */
export function setSheetTempo(value) {
  sheetTempo = value;
  show();
}

export const renderMetronome = show;

export function initMetronome() {
  $('bpm-range').min = MIN_BPM;
  $('bpm-range').max = MAX_BPM;
  $('bpm-range').oninput = e => setBpm(+e.target.value);
  for (const [id, step] of [['slower', -1], ['faster', 1]]) $(id).onclick = () => setBpm(bpm + step);
  $('play').onclick = () => (timer ? stopMetronome() : start());
  $('tap').onpointerdown = () => {
    const now = performance.now();
    taps = [...taps.filter(time => now - time < 2500), now];
    const found = tapTempo(taps);
    if (found) setBpm(found);
  };
  $('sheet-tempo').onclick = () => setBpm(sheetTempo);
  for (const b of $('meters').children) b.onclick = () => { beats = +b.dataset.beats; beat = 0; show(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopMetronome(); });
  show();
}
