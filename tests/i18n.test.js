import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEXTS, pickLanguage, setLanguage, t } from '../js/i18n.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('le due lingue hanno le stesse voci, con gli stessi dati', () => {
  assert.deepEqual(Object.keys(TEXTS.zh), Object.keys(TEXTS.it));
  for (const id of Object.keys(TEXTS.it)) {
    assert.equal(typeof TEXTS.zh[id], typeof TEXTS.it[id], id);
    assert.equal(TEXTS.zh[id].length > 0, TEXTS.it[id].length > 0, id);
  }
});

test('ogni testo usato dalla pagina e dal codice esiste, e nessuno avanza', () => {
  const page = [...read('index.html').matchAll(/data-(?:t|label|placeholder)="(\w+)"/g)].map(m => m[1]);
  const code = ['app', 'diagrams', 'library', 'tuner', 'metronome'].map(f => read(`js/${f}.js`)).join('');
  const used = new Set([...page, ...[...code.matchAll(/'(\w+)'/g)].map(m => m[1])]);
  for (const id of page) assert.ok(id in TEXTS.it, id);
  for (const [, id] of code.matchAll(/\b(?:t|say)\(\[?'(\w+)'/g)) assert.ok(id in TEXTS.it, id);
  assert.deepEqual(Object.keys(TEXTS.it).filter(id => !used.has(id)), []);
});

test('il testo italiano della pagina coincide con quello tradotto', () => {
  for (const [, id, text] of read('index.html').matchAll(/data-t="(\w+)">([^<]+)</g)) assert.equal(text, TEXTS.it[id], id);
});

test('lingua scelta: prima quella salvata, poi quella del dispositivo', () => {
  assert.equal(pickLanguage('it', ['zh-CN']), 'it');
  assert.equal(pickLanguage(null, ['zh-Hans-CN', 'it']), 'zh');
  assert.equal(pickLanguage(null, ['en-US', 'zh-TW']), 'zh');
  assert.equal(pickLanguage(null, ['en-US']), 'it');
  assert.equal(pickLanguage('xx', undefined), 'it');
});

test('messaggi con dati', () => {
  setLanguage('zh');
  assert.equal(t('found', 26, 1), '找到 26 个和弦。请检查标红的 1 个。点击和弦可查看弹法。');
  setLanguage('it');
  assert.equal(t('found', 1, 0), '1 accordo trovato. Toccane uno per vedere come si suona.');
});
