import test from 'node:test';
import assert from 'node:assert/strict';
import { data } from './helpers.js';
import { prepareCountry, scoreDrawing, scoreGuess } from '../js/scoring.js';
import { bbox } from '../js/geometry.js';

/** The country as somebody might draw it: moved, scaled, and leaning over by `lean`. */
function draw(country, { lean = 0, scale = 0.4, dx = 0.1, dy = 0.2 } = {}) {
  const b = bbox(country.shape);
  const k = scale / Math.max(b.w, b.h);
  return [country.shape.map(([x, y]) => [(x - b.minX) * k + dx + lean * (y - b.minY) * k, (y - b.minY) * k + dy])];
}

test('a perfect drawing of any country scores near 100, wherever and however big', () => {
  for (const c of data.all) {
    for (const how of [{}, { scale: 0.8, dx: 0.05, dy: 0 }]) {
      const { score, error } = scoreDrawing(draw(c, how), c);
      assert.equal(error, null);
      assert.ok(score >= 88, `${c.name}: ${score}`);
    }
  }
});

test('a worse drawing scores less', () => {
  for (const name of ['France', 'Chile', 'Romania', 'Brazil']) {
    const c = data.byName.get(name);
    const [good, fair, poor] = [0, 0.2, 0.6].map((lean) => scoreDrawing(draw(c, { lean }), c).score);
    assert.ok(good > fair && fair > poor, `${name}: ${good} ${fair} ${poor}`);
  }
});

test('another country scores badly', () => {
  assert.ok(scoreDrawing(draw(data.byName.get('Chile')), data.byName.get('Australia')).score < 20);
});

test('what isn’t a drawing scores 0 and says why', () => {
  const c = data.byName.get('France');
  const line = Array.from({ length: 50 }, (_, i) => [0.1 + i * 0.015, 0.5]);
  const dot = Array.from({ length: 50 }, (_, i) => [0.5 + i * 0.0001, 0.5 + (i % 3) * 0.0001]);
  for (const [strokes, why] of [[[], 'empty'], [[[[0.1, 0.1], [0.9, 0.9]]], 'tooFew'], [[dot], 'tooSmall'], [[line], 'flat']]) {
    const { score, error, P } = scoreDrawing(strokes, c);
    assert.deepEqual([score, error, P], [0, why, null]);
  }
});

test('guesses: quick is 100, slow never below 50, wrong is 0', () => {
  assert.deepEqual([[true, 1], [true, 5], [true, 10], [true, 500], [false, 1]].map((a) => scoreGuess(...a)), [100, 100, 90, 50, 0]);
});

test('every country has a shape that can be measured', () => {
  for (const c of data.all) assert.ok(prepareCountry(c).compactness > 0.02, c.name);
});
