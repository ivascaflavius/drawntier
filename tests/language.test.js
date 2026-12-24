// Every language has to say the same things, in the same shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data } from './helpers.js';
import { ACHIEVEMENTS } from '../js/achievements.js';
import { TEXTS, LANGUAGES, capitalName, countryName, deviceLanguage } from '../js/text.js';

const { en } = TEXTS;
const { ro } = TEXTS;
// [path, value] for every phrase.
const flat = (v, path = '') => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => flat(x, path ? `${path}.${k}` : k)) : [[path, v]]);
const shape = (t) => flat(t).map(([path, v]) => `${path} ${typeof v} ${typeof v === 'function' ? v.length : ''}`).sort();

for (const [code, text] of Object.entries(TEXTS)) {
  test(`${code}: has every phrase, and nothing extra`, () => {
    assert.deepEqual(shape(text), shape(en));
    for (const [path, v] of flat(text)) if (typeof v === 'string') assert.ok(v.trim() === v && v.length, path);
  });
}

test('the device decides the language until the reader does', () => {
  assert.deepEqual(Object.keys(LANGUAGES), Object.keys(TEXTS));
  assert.deepEqual([['en-GB'], ['de'], []].map((list) => deviceLanguage(list)), ['en', 'en', 'en']);
  assert.equal(deviceLanguage(['fr-FR', 'ro-RO', 'en']), 'ro');
});

test('Romanian: counts take "de" from twenty on', () => {
  assert.deepEqual([1, 2, 19, 20, 100, 101, 119, 120].map(ro.rounds), ['o rundă', '2 runde', '19 runde', '20 de runde', '100 de runde', '101 runde', '119 runde', '120 de runde']);
});

test('Romanian: comma-below letters, not the old cedilla ones', () => {
  for (const [path, v] of flat(ro)) assert.ok(!/[\u015f\u0163\u015e\u0162]/.test(String(v)), path);
});

test('phrases with values never show a hole in them', () => {
  for (const [code, text] of Object.entries(TEXTS)) for (const [path, v] of flat(text)) {
    if (typeof v !== 'function') continue;
    for (const n of [0, 1, 2, 20]) {
      const said = v(...Array(v.length).fill(n));
      assert.ok(!/undefined|NaN|null|  /.test(said) && said.trim() === said, `${code} ${path}: ${said}`);
    }
  }
});

test('every phrase the page asks for is there', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [, path] of html.matchAll(/data-(?:t|label)="([^"]+)"/g)) assert.equal(typeof path.split('.').reduce((o, k) => o?.[k], en), 'string', path);
});

test('every achievement has a title and a description', () => {
  for (const { id, group } of ACHIEVEMENTS) assert.ok(en.achievementList[id]?.length === 2 && en.achievementGroups[group], id);
  assert.equal(Object.keys(en.achievementList).length, ACHIEVEMENTS.length);
});

test('countries and capitals follow the language', () => {
  const by = (name) => data.byName.get(name);
  assert.deepEqual([countryName(by('Germany'), 'ro'), countryName(by('Germany'), 'en'), capitalName(by('Romania'), 'ro'), capitalName(by('Romania'), 'en'), capitalName(by('Kenya'), 'ro')], ['Germania', 'Germany', 'București', 'Bucharest', 'Nairobi']);
  for (const c of data.all) assert.ok(!/[\u015f\u0163\u015e\u0162]/.test(c.ro + (c.capitalRo || '')), c.name);
});
