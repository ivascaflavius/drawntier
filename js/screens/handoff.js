// handoff.js
// Before each turn: whose it is, and what to draw.

import { app, el, enter, go, on, $ } from '../app.js';
import { playSound } from '../audio.js';
import { maxTotal, ranking } from '../game.js';
import { vibrate } from '../phone.js';
import { T, capitalName, countryName, playerName } from '../text.js';
import { clue, country, player, roundLabel, showFlag } from './turns.js';

function showPrompt() {
  const prompt = $('handoff-prompt');
  const flag = $('handoff-flag');
  flag.hidden = true;
  if (app.game.settings.game === 'guess') { prompt.replaceChildren(el('strong', '', T.options.game.guess)); return; }
  const c = country();
  if (clue() === 'flag') { prompt.textContent = T.drawFlag; showFlag(flag, c, T.flagAlt); return; }
  prompt.replaceChildren(`${clue() === 'capital' ? T.drawCapital : T.draw} `, el('strong', '', clue() === 'capital' ? capitalName(c) : countryName(c)));
}

enter.handoff = () => {
  const { game } = app;
  const { settings: s, players, round, turn } = game;
  const several = players.length > 1;
  const p = player();
  const title = $('handoff-title');
  title.textContent = several ? T.passTo(playerName(p)) : game.kind === 'practice' ? T.practice : game.kind === 'daily' ? T.daily : T.roundTitle(round + 1);
  title.className = several ? `player-text p${p.colour + 1}` : '';
  $('handoff-round').textContent = several || game.kind === 'daily' ? roundLabel() : '';
  const challenge = $('handoff-challenge');
  challenge.hidden = !(round === 0 && turn === 0 && (game.kind === 'challenge' || game.beat !== null));
  challenge.textContent = T.challenge(game.beat, maxTotal(game));
  showPrompt();
  const draw = s.game === 'draw';
  $('handoff-badge').hidden = !draw;
  $('handoff-rules').textContent = [
    draw ? T.hints.input[s.input] : T.hints.game.guess,
    draw && s.assist !== 'none' && T.hints.assist[s.assist],
    s.timer && `${T.labels.timer}: ${T.seconds(s.timer)}.`,
  ].filter(Boolean).join(' ');

  const standings = $('standings');
  standings.hidden = !(several && round > 0);
  standings.replaceChildren(...ranking(game).map((q) => {
    const li = el('li');
    li.append(el('span', `dot p${q.colour + 1}`), el('span', 'grow', playerName(q)), el('strong', '', String(q.total)));
    return li;
  }));
  if (several) { vibrate(60); playSound('turn'); }
  $('btn-ready').focus({ preventScroll: true });
};
on('btn-ready', () => go(app.game.settings.game === 'draw' ? 'playing' : 'guessing'));
