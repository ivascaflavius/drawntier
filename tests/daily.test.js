import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_DAYS, dayOf, finishDay, isDay, randomFrom, streakOn } from '../js/daily.js';

const some = (text, n = 5) => { const r = randomFrom(text); return Array.from({ length: n }, r); };

test('the same day gives the same game, another day another one', () => {
  assert.deepEqual(some('2026-12-24'), some('2026-12-24'));
  assert.notDeepEqual(some('2026-12-24'), some('2026-12-25'));
});
test('the numbers are spread evenly', () => {
  const tens = Array(10).fill(0);
  for (const n of some('even', 20000)) tens[Math.floor(n * 10)]++;
  assert.ok(tens.every((n) => n > 1800 && n < 2200), String(tens));
});
test('a day is written by the clock on the device', () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 0, 1)), '2026-01-05');
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
test('only real days are accepted from a link', () => {
  assert.deepEqual(['2028-02-29', '2026-02-29', '2026-13-01', 'today', '2026-1-1', ''].map(isDay), [true, false, false, false, false, false]);
});
test('days in a row add up, across months and years', () => {
  let days = NO_DAYS;
  for (const day of ['2026-12-30', '2026-12-31', '2027-01-01']) days = finishDay(days, day, day);
  assert.equal(streakOn(days, '2027-01-01'), 3);
  assert.equal(streakOn(days, '2027-01-02'), 3); // still time today
  assert.equal(streakOn(days, '2027-01-03'), 0);
  assert.equal(finishDay(days, '2027-01-05', '2027-01-05').streak, 1);
});
test('playing a day twice, or an old one, changes nothing', () => {
  const days = { last: '2026-12-24', streak: 4 };
  assert.equal(finishDay(days, '2026-12-24', '2026-12-24'), days);
  assert.equal(finishDay(days, '2026-12-01', '2026-12-24'), days);
});
test('a game that ends after midnight counts for the day it began', () => {
  assert.deepEqual(finishDay({ last: '2026-12-30', streak: 1 }, '2026-12-31', '2027-01-01'), { last: '2026-12-31', streak: 2 });
});
test('a clock that was once wrong does not block the days after', () => {
  assert.deepEqual(finishDay({ last: '2030-01-01', streak: 9 }, '2026-12-24', '2026-12-24'), { last: '2026-12-24', streak: 1 });
});
