// setup.js
// Choosing the next game.

import { app, choices, el, enter, on, $ } from '../app.js';
import { REGIONS, poolFor } from '../countries.js';
import { CLUES, askable } from '../clues.js';
import { ASSISTS, DIFFICULTIES, GAMES, INPUTS, MAX_PLAYERS, NAME_MAX, ROUNDS, TIMERS, cleanName } from '../settings.js';
import { store } from '../store.js';
import { T } from '../text.js';
import { withIntro } from './intro.js';
import { beginNormal } from './turns.js';

const named = (list, words) => list.map((v) => [v, words[v]]);
const numbers = (list) => list.map((v) => [v, String(v)]);
const FIELDS = [
  { key: 'game', options: named(GAMES, T.options.game), hint: (s) => T.hints.game[s.game] },
  { key: 'region', options: named(REGIONS, T.options.region), wrap: true },
  { key: 'difficulty', options: named(DIFFICULTIES, T.options.difficulty), hint: (s) => T.hints.pool(poolSize(s), s.rounds) },
  { key: 'clue', options: named(CLUES, T.options.clue), hint: (s) => T.hints.clue[s.clue], draw: true, wrap: true },
  { key: 'pin', options: named([false, true], T.options.pin), hint: (s) => T.hints.pin[s.pin], draw: true },
  { key: 'input', options: named(INPUTS, T.options.input), hint: (s) => T.hints.input[s.input], draw: true },
  { key: 'assist', options: named(ASSISTS, T.options.assist), hint: (s) => T.hints.assist[s.assist], draw: true },
  { key: 'timer', options: named(TIMERS, T.options.timer) },
  { key: 'rounds', options: numbers(ROUNDS) },
  { key: 'players', options: numbers(Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1)) },
];
const poolSize = (s) => (app.data ? askable(poolFor(app.data, s.difficulty, s.region), s).length : 0);
const save = () => store.set('settings', app.settings);

let refresh = () => {};

function nameInputs(box) {
  box.replaceChildren(...Array.from({ length: app.settings.players }, (_, i) => {
    const row = el('div', 'name-row');
    const input = el('input');
    Object.assign(input, { type: 'text', maxLength: NAME_MAX, autocomplete: 'off', spellcheck: false, placeholder: T.player(i + 1), value: app.settings.names[i] });
    input.setAttribute('aria-label', T.nameOf(i + 1));
    input.addEventListener('change', () => {
      app.settings.names[i] = cleanName(input.value);
      input.value = app.settings.names[i];
      save();
    });
    row.append(el('span', `dot p${i + 1}`), input);
    return row;
  }));
}

function build() {
  const names = el('div', 'names');
  const parts = FIELDS.map(({ key, options, hint, wrap, draw }) => {
    const field = el('div', 'field');
    const seg = el('div', wrap ? 'wrap' : '');
    const words = hint && el('p', 'hint');
    choices(seg, options, () => app.settings[key], (v) => {
      app.settings[key] = v;
      if (key === 'players') nameInputs(names);
      refresh();
      save();
    }, T.labels[key]);
    field.append(el('div', 'label', T.labels[key]), seg);
    if (words) field.append(words);
    if (key === 'players') field.append(names);
    return { field, update: () => { field.hidden = !!draw && app.settings.game !== 'draw'; if (words) words.textContent = hint(app.settings); } };
  });
  refresh = () => parts.forEach((p) => p.update());
  $('setup-fields').replaceChildren(...parts.map((p) => p.field));
  nameInputs(names);
  refresh();
}

enter.setup = build;
on('btn-start', () => { save(); withIntro(beginNormal); });
