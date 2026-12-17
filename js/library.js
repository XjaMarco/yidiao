// Pagina "Accordi": tutti i tipi di accordo su una fondamentale, al pianoforte e alla chitarra.
import { KEYS, parseChord } from './transpose.js';
import { normalizeChord } from './detect.js';
import { chordNotes } from './chords.js';
import { guitarSvg, pianoSvg } from './diagrams.js';
import { language, t } from './i18n.js';

export const GROUPS = [
  { it: 'Triadi', zh: '三和弦', types: [
    ['', 'maggiore', '大三和弦'], ['m', 'minore', '小三和弦'], ['dim', 'diminuito', '减三和弦'],
    ['aug', 'aumentato', '增三和弦'], ['5', 'quinta (power chord)', '强力和弦'],
  ] },
  { it: 'Sospesi, con nona e con sesta', zh: '挂留、加九与六和弦', types: [
    ['sus2', 'sospeso di seconda', '挂二和弦'], ['sus4', 'sospeso di quarta', '挂四和弦'], ['add9', 'con nona aggiunta', '加九和弦'],
    ['6', 'maggiore con sesta', '大六和弦'], ['m6', 'minore con sesta', '小六和弦'],
  ] },
  { it: 'Settime', zh: '七和弦', types: [
    ['7', 'settima di dominante', '属七和弦'], ['maj7', 'settima maggiore', '大七和弦'], ['m7', 'minore settima', '小七和弦'],
    ['m(maj7)', 'minore con settima maggiore', '小大七和弦'], ['m7b5', 'semidiminuito', '半减七和弦'],
    ['dim7', 'settima diminuita', '减七和弦'], ['7sus4', 'settima sospesa di quarta', '属七挂四和弦'],
  ] },
  { it: 'None, undicesime e tredicesime', zh: '九、十一与十三和弦', types: [
    ['9', 'nona di dominante', '属九和弦'], ['maj9', 'nona maggiore', '大九和弦'], ['m9', 'minore nona', '小九和弦'],
    ['11', 'undicesima', '属十一和弦'], ['m11', 'minore undicesima', '小十一和弦'], ['13', 'tredicesima', '属十三和弦'],
    ['maj13', 'tredicesima maggiore', '大十三和弦'], ['7b9', 'settima con nona minore', '属七降九和弦'], ['7#9', 'settima con nona aumentata', '属七升九和弦'],
  ] },
];

const ENHARMONIC = { Db: 'C#/Db', Eb: 'D#/Eb', 'F#': 'F#/Gb', Ab: 'G#/Ab', Bb: 'A#/Bb' };

/** Nei minori e diminuiti si scrive di solito C#m e G#m, non Dbm e Abm. */
export const chordName = (key, quality) => ((/^(m(?!aj)|dim)/.test(quality) && { Db: 'C#', Ab: 'G#' }[key]) || key) + quality;

/** Accordo scritto a mano: "am7/g" vale "Am7/G". Null se non è un accordo. */
export function searchChord(text) {
  const name = normalizeChord(text.trim().replace(/^[a-g]/, c => c.toUpperCase()).replace(/\/([a-g])/, (_, c) => `/${c.toUpperCase()}`));
  return parseChord(name) ? name : null;
}

let root = 'C', show = () => {};
const $ = id => document.getElementById(id);

function entry(name, type = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'entry';
  b.ariaLabel = `${name} ${type}`.trim();
  const { notes, bass } = chordNotes(name);
  b.innerHTML = `<span class="entry-title"><strong>${name}</strong><span>${type}</span></span>
    <span class="entry-notes">${notes.map(n => n.name).join(' ')}${bass ? t('bass', bass.name) : ''}</span>
    <span class="entry-piano">${pianoSvg(name)}</span><span class="entry-guitar">${guitarSvg(name)}</span>`;
  b.onclick = () => show(name);
  return b;
}

function grid(entries) {
  const div = document.createElement('div');
  div.className = 'entries';
  div.append(...entries);
  return div;
}

export function renderLibrary() {
  const text = $('search').value.trim(), list = $('library-list');
  for (const b of $('roots').children) b.ariaPressed = String(!text && b.dataset.root === root);
  if (text) {
    const found = searchChord(text), note = document.createElement('p');
    note.textContent = t('invalid');
    list.replaceChildren(found ? grid([entry(found)]) : note);
    return;
  }
  list.replaceChildren(...GROUPS.map(group => {
    const section = document.createElement('section'), title = document.createElement('h3');
    title.textContent = group[language()];
    section.append(title, grid(group.types.map(([q, it, zh]) => entry(chordName(root, q), { it, zh }[language()]))));
    return section;
  }));
}

/** onShow(nome): apre la finestra grande dell'accordo. */
export function initLibrary(onShow) {
  show = onShow;
  for (const key of KEYS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.root = key;
    b.textContent = ENHARMONIC[key] ?? key;
    b.onclick = () => { root = key; $('search').value = ''; renderLibrary(); };
    $('roots').append(b);
  }
  $('search').oninput = renderLibrary;
}
