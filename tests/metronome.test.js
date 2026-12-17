import test from 'node:test';
import assert from 'node:assert/strict';
import { clampBpm, tapTempo, tempoName } from '../js/metronome.js';

test('tempo dai tocchi', () => {
  assert.equal(tapTempo([0]), null);
  assert.equal(tapTempo([0, 500, 1000, 1500]), 120);
  assert.equal(tapTempo([0, 5000, 5800, 6610, 7400, 8200]), 75); // conta solo gli ultimi quattro intervalli
  assert.equal(tapTempo([0, 100]), 250);
});

test('limiti e nomi del tempo', () => {
  assert.deepEqual([clampBpm(10), clampBpm(80.4), clampBpm(400)], [30, 80, 250]);
  assert.deepEqual([50, 70, 90, 110, 140, 200].map(tempoName), ['Largo', 'Adagio', 'Andante', 'Moderato', 'Allegro', 'Presto']);
});
