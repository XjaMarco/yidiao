// Pagina "Accordatore": ascolta dal microfono, oppure suona la nota della corda.
import { TUNINGS, cents, detectPitch, frequency, nearest, noteName, octave, range } from './pitch.js';
import { t } from './i18n.js';

const $ = id => document.getElementById(id);
const IN_TUNE = 4; // centesimi di semitono
const HOLD = 1500; // ms in cui l'ultima lettura resta visibile

let instrument = 'guitar6', locked = null; // locked: corda scelta a mano
let audio = null, mic = null, timer = 0, starting = false;
let recent = [], heardAt = 0, muteUntil = 0, message = 'tunerIdle';

const strings = () => TUNINGS[instrument];
const label = midi => `${noteName(midi)}<sub>${octave(midi)}</sub>`;

function context() {
  audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
  audio.resume();
  return audio;
}

function say(id) {
  if (id !== message || !$('tuner-message').textContent) $('tuner-message').textContent = t(id);
  message = id;
}

function showReading(hz, midi) {
  const off = hz ? cents(hz, midi) : 0, ok = !!hz && Math.abs(off) <= IN_TUNE;
  $('tuner').classList.toggle('in-tune', ok);
  $('tuner').classList.toggle('heard', !!hz);
  $('tuner-note').innerHTML = midi ? label(midi) : '–';
  $('needle').style.transform = `translateX(${Math.max(-50, Math.min(50, off))}cqw)`;
  const sign = Math.round(off) > 0 ? '+' : Math.round(off) < 0 ? '−' : '';
  $('tuner-detail').textContent = hz ? `${hz.toFixed(1)} Hz, ${t('cents', sign + Math.abs(Math.round(off)))}` : midi ? `${frequency(midi).toFixed(1)} Hz` : '';
  for (const b of $('strings').children) b.classList.toggle('active', +b.dataset.midi === midi);
  if (hz) say(ok ? 'tunerOk' : off < 0 ? 'tunerUp' : 'tunerDown');
}

function idle() {
  recent = [];
  heardAt = 0;
  showReading(null, locked);
  say(mic ? 'tunerPlay' : 'tunerIdle');
}

function listen() {
  const now = performance.now();
  if (now < muteUntil) { recent = []; return; } // sta suonando la nota di riferimento
  const { analyser, samples } = mic;
  analyser.getFloatTimeDomainData(samples);
  // Alla chitarra basta un tratto più corto, e l'ago risponde prima.
  const heard = instrument === 'guitar6' ? samples.subarray(samples.length / 2) : samples;
  const hz = detectPitch(heard, audio.sampleRate, range(strings()));
  if (!hz) {
    if (heardAt && now - heardAt > HOLD) idle();
    return;
  }
  // Un salto vuol dire nota nuova; la mediana toglie le letture isolate sbagliate.
  if (recent.length && Math.abs(1200 * Math.log2(hz / recent.at(-1))) > 80) recent = [];
  recent = [...recent, hz].slice(-5);
  if (recent.length < 2) return;
  heardAt = now;
  const middle = [...recent].sort((a, b) => a - b)[recent.length >> 1];
  showReading(middle, locked ?? nearest(middle, strings()));
}

async function start() {
  if (mic || starting) return;
  starting = true;
  try {
    const ctx = context();
    // Le correzioni pensate per la voce deformano il suono di una corda.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 8192;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    mic = { stream, source, analyser, samples: new Float32Array(analyser.fftSize) };
    timer = setInterval(listen, 70);
    if (document.body.dataset.page !== 'tuner') return stopTuner(); // pagina cambiata mentre si dava il permesso
    updateButton();
    idle();
  } catch (err) {
    console.warn(err);
    say(err.name === 'NotAllowedError' ? 'micDenied' : 'micMissing');
  } finally {
    starting = false;
  }
}

/** Spegne il microfono: succede anche uscendo dalla pagina. */
export function stopTuner() {
  if (!mic) return;
  clearInterval(timer);
  mic.source.disconnect();
  for (const track of mic.stream.getTracks()) track.stop();
  mic = null;
  updateButton();
  idle();
}

// Nota di riferimento ricca di armoniche: il Si grave si sente anche da un altoparlante piccolo.
function play(midi) {
  const ctx = context(), at = ctx.currentTime + 0.02;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  const harmonics = Float32Array.from({ length: 13 }, (_, h) => (h ? 1 / h ** 1.2 : 0));
  osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(13), harmonics));
  osc.frequency.value = frequency(midi);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.35, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 2.2);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 2.3);
  muteUntil = performance.now() + 2500;
}

function choose(midi) {
  locked = midi;
  for (const b of $('strings').children) b.ariaPressed = String(+b.dataset.midi === midi);
  $('auto').ariaPressed = String(midi === null);
  idle();
}

function updateButton() {
  $('mic-text').textContent = t(mic ? 'micStop' : 'micStart');
  $('mic').classList.toggle('dark', !mic);
}

export function renderTuner() {
  const before = message;
  for (const b of $('instruments').children) b.ariaPressed = String(b.dataset.instrument === instrument);
  $('tuner-title').textContent = t(instrument);
  $('strings').replaceChildren(...strings().map((midi, i) => {
    const b = document.createElement('button'), number = strings().length - i;
    b.type = 'button';
    b.dataset.midi = midi;
    b.innerHTML = `<small>${number}</small><strong>${label(midi)}</strong>`;
    b.ariaLabel = t('stringLabel', number, `${noteName(midi)}${octave(midi)}`);
    b.onclick = () => { choose(midi); play(midi); };
    return b;
  }));
  $('tuner-message').textContent = ''; // da riscrivere se è cambiata la lingua
  updateButton();
  choose(locked);
  if (before === 'micDenied' || before === 'micMissing') say(before);
}

export function initTuner() {
  for (const b of $('instruments').children) b.onclick = () => { instrument = b.dataset.instrument; locked = null; renderTuner(); };
  $('auto').onclick = () => choose(null);
  $('mic').onclick = () => (mic ? stopTuner() : start());
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopTuner(); });
}
