// guess.js
// Guess the shape: an outline and four names.

import { app, el, enter, leave, redraw, say, $ } from '../app.js';
import { playSound } from '../audio.js';
import { elapsed, showTime, startClock, stopClock } from '../clock.js';
import { drawOutline } from '../draw.js';
import { addTurn } from '../game.js';
import { prepareCountry, scoreGuess } from '../scoring.js';
import { countryName } from '../text.js';
import { country, player, roundLabel, save, show, showPlayer } from './turns.js';

let answered = false;
let drawnFor = null;

function draw() {
  if (app.screen !== 'guessing') return;
  const wrap = $('guess-wrap');
  drawOutline($('guess-canvas'), Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight)), prepareCountry(drawnFor).norm, app.pal);
}
new ResizeObserver(draw).observe($('guess-wrap'));

function answer(name, button) {
  if (answered) return;
  answered = true;
  const seconds = elapsed();
  stopClock();
  const c = country();
  const correct = name === c.name;
  playSound(correct ? 'right' : 'wrong');
  button?.classList.add(correct ? 'right' : 'wrong');
  $('choices').querySelectorAll('button').forEach((b) => { b.disabled = true; });
  addTurn(app.game, { score: scoreGuess(correct, seconds), choice: name, correct, seconds });
  save();
  say(countryName(c));
  const { game } = app;
  setTimeout(() => { if (app.game === game && app.screen === 'guessing') show(); }, 700);
}

enter.guessing = () => {
  answered = false;
  drawnFor = country();
  showPlayer($('guess-player'), player());
  $('guess-round').textContent = roundLabel();
  $('choices').replaceChildren(...app.game.choices[app.game.round].map((name) => {
    const b = el('button', 'btn', countryName(app.data.byName.get(name)));
    b.type = 'button';
    b.addEventListener('click', () => answer(name, b));
    return b;
  }));
  draw();
  const { timer } = app.game.settings;
  $('guess-timer').hidden = !timer;
  startClock(timer, timer ? (t) => showTime('guess-timer', timer, t) : null, () => answer(null, null));
};
leave.guessing = stopClock;
redraw.guessing = draw;
