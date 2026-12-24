import test from 'node:test';
import assert from 'node:assert/strict';
import { data, flags } from './helpers.js';
import { REGIONS, REGION_MEMBERS, poolFor } from '../js/countries.js';
import { PIN_POINTS, askable, canClue, canPin, capitalPoint, dealClues, scorePin } from '../js/clues.js';
import { PLACES } from '../js/places.js';
import { randomFrom } from '../js/daily.js';
import { ROUNDS } from '../js/settings.js';

const by = (name) => data.byName.get(name);

test('the pools hold what the README says', () => {
  assert.deepEqual(['easy', 'medium', 'hard'].map((d) => data.pools[d].length), [55, 118, 151]);
  assert.equal(REGIONS.slice(1).reduce((n, r) => n + poolFor(data, 'hard', r).length, 0), 151);
});

test('every country has a region, a code of its own and a Romanian name', () => {
  assert.deepEqual(Object.keys(PLACES).sort(), data.all.map((c) => c.name).sort());
  assert.equal(data.byIso.size, data.all.length);
  for (const c of data.all) {
    assert.match(c.iso, /^[a-z]{2}$/, c.name);
    assert.ok(c.ro, c.name);
    assert.ok(REGION_MEMBERS[c.region].includes(c.name), c.name);
    assert.equal(!!c.capital, !!c.at, c.name);
  }
});

test('places that aren’t UN members, and disputed flags and capitals, are never asked', () => {
  for (const name of ['Kosovo', 'Taiwan', 'Palestine', 'W. Sahara', 'Greenland']) assert.equal(by(name), undefined);
  for (const name of ['Israel', 'Bolivia', 'South Africa']) assert.ok(!canClue(by(name), 'capital') && !canPin(by(name)), name);
  assert.ok(!canClue(by('Afghanistan'), 'flag') && !flags.af);
  assert.ok(!canClue(by('Chad'), 'flag') && canClue(by('Romania'), 'flag'));
});

test('every flag that can be asked is there, and is a plain picture', () => {
  for (const c of data.all.filter((x) => canClue(x, 'flag'))) assert.ok(flags[c.iso], c.name);
  for (const [iso, svg] of Object.entries(flags)) {
    assert.ok(data.byIso.has(iso), iso);
    assert.ok(/^<svg [^>]*viewBox="0 0 640 480"/.test(svg) && !/<script|\son\w+=|href="http/i.test(svg), iso);
  }
});

test('capitals are where they should be', () => {
  assert.ok(!canPin(by('Denmark')), 'Copenhagen is on an island');
  assert.ok(data.all.filter(canPin).length > 135);
  for (const c of data.all.filter(canPin)) {
    const here = capitalPoint(c);
    assert.deepEqual(scorePin(c, here), { points: PIN_POINTS, km: 0 }, c.name);
    const [x, y] = here;
    assert.ok(scorePin(c, [x + 5, y]).points === 0 && scorePin(c, [x + 5, y]).km > 0, c.name);
  }
  // Paris is in the north of France, Brasília inland.
  assert.ok(capitalPoint(by('France'))[1] < 0);
  // Paris to Marseille is about 660 km.
  const fr = by('France');
  const [x, y] = capitalPoint(fr);
  const k = fr.frame.k;
  const marseille = [x + (5.37 - 2.33) * Math.cos(fr.center[1] * Math.PI / 180) * k, y + (48.87 - 43.3) * k];
  assert.ok(Math.abs(scorePin(fr, marseille).km - 660) < 40, String(scorePin(fr, marseille).km));
});

test('a nearer pin never earns less', () => {
  const c = by('Brazil');
  const [x, y] = capitalPoint(c);
  let last = PIN_POINTS;
  for (let d = 0; d < 1; d += 0.02) { const { points } = scorePin(c, [x + d, y]); assert.ok(points <= last); last = points; }
  assert.equal(last, 0);
});

test('clues are only dealt where they work, and mixed ones really are', () => {
  const random = randomFrom('clues');
  const clues = dealClues(data.all, 'mixed', random);
  data.all.forEach((c, i) => assert.ok(canClue(c, clues[i]), c.name));
  assert.deepEqual([...new Set(clues)].sort(), ['capital', 'flag', 'name']);
});

test('every combination of settings leaves something to play', () => {
  for (const difficulty of ['easy', 'medium', 'hard']) for (const region of REGIONS) for (const clue of ['name', 'flag', 'capital', 'mixed']) for (const pin of [false, true]) {
    const n = askable(poolFor(data, difficulty, region), { game: 'draw', clue, pin }).length;
    assert.ok(n >= ROUNDS[0], `${difficulty} ${region} ${clue} ${pin}: ${n}`);
  }
});
