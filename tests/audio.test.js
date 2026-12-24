import test from 'node:test';
import assert from 'node:assert/strict';
import { beat } from '../js/audio.js';

test('the music stays gentle, in range, and never stops for long', () => {
  let quiet = 0;
  for (let n = 0; n < 500; n++) {
    const notes = beat(n);
    quiet = notes.length ? 0 : quiet + 1;
    assert.ok(quiet < 4, `silent at ${n}`);
    assert.ok(notes.reduce((sum, { gain }) => sum + gain, 0) <= 0.5);
    for (const { freq } of notes) assert.ok(freq > 60 && freq < 1200, `${freq}`);
  }
});
