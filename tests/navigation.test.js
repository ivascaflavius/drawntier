import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { backAction, createNavigation } from '../js/navigation.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const screens = [...html.matchAll(/id="screen-(\w+)"/g)].map((m) => m[1]);
const dialogs = [...html.matchAll(/id="dialog-(\w+)"/g)].map((m) => m[1]);

test('Back leaves only from the bare menu, on every screen and dialog there is', () => {
  assert.equal(screens.length, 14);
  for (const screen of screens) {
    assert.equal(backAction({ screen, dialog: null }) === 'exit', screen === 'menu', screen);
    for (const dialog of dialogs) assert.equal(backAction({ screen, dialog }), dialog === 'pause' ? 'resume' : 'close-dialog');
  }
});

test('Back pauses a game in progress instead of leaving it', () => {
  for (const screen of ['playing', 'guessing', 'pin', 'handoff', 'reveal']) assert.equal(backAction({ screen, dialog: null }), 'pause');
  for (const screen of ['setup', 'atlas', 'help', 'about', 'results']) assert.equal(backAction({ screen, dialog: null }), 'back');
});

test('one extra entry in the history while there is something to go back to', () => {
  const target = new EventTarget();
  let entries = 1;
  const history = { pushState: () => { entries++; }, back: () => { entries--; target.dispatchEvent(new Event('popstate')); } };
  const at = { screen: 'menu', dialog: null };
  const acts = [];
  const nav = createNavigation({ where: () => at, act: (a) => { acts.push(a); if (a === 'pause') at.dialog = 'pause'; else if (a === 'back') at.screen = 'menu'; else at.dialog = null; }, history, target });
  nav.refresh();
  assert.equal(entries, 1);
  at.screen = 'playing';
  nav.refresh();
  assert.equal(entries, 2);
  history.back();
  assert.deepEqual([acts, entries], [['pause'], 2]);
  history.back();
  assert.deepEqual([acts.at(-1), entries], ['resume', 2]);
  at.screen = 'menu';
  nav.refresh();
  assert.equal(entries, 1, 'nothing left over on the menu');
});
