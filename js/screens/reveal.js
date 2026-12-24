// reveal.js
// After everyone's turn: the drawings with the real outline laid on top.

import { app, el, enter, leave, on, redraw, reducedMotion, say, $ } from '../app.js';
import { playSound } from '../audio.js';
import { PEEK_COST } from '../clues.js';
import { drawGraticule, drawOutline, setupCanvas, tracePath, withAlpha } from '../draw.js';
import { nextStage } from '../game.js';
import { bbox, clamp01, fitTransform } from '../geometry.js';
import { prepareCountry } from '../scoring.js';
import { T, capitalName, countryName, playerName } from '../text.js';
import { colourOf, country, leaveGame, roundLabel, show, showFlag } from './turns.js';

let soundTimer = 0;
const frames = new Set();
const CARD_CHROME = 76; // the name above the drawing and the line below it, in pixels
const GAP = 12;

function countUp(node, target) {
  if (reducedMotion()) { node.textContent = String(target); return; }
  const start = performance.now() + 900;
  const tick = (now) => {
    const p = clamp01((now - start) / 700);
    node.textContent = String(Math.round(target * (1 - (1 - p) ** 3)));
    if (p < 1) { const id = requestAnimationFrame((t) => { frames.delete(id); tick(t); }); frames.add(id); }
  };
  tick(performance.now());
}

/** One shape with the other cut out of it. */
function difference(size, keep, cut, t, colour) {
  const canvas = document.createElement('canvas');
  const c = setupCanvas(canvas, size);
  tracePath(c, keep, t);
  c.fillStyle = colour;
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  tracePath(c, cut, t);
  c.fill();
  return canvas;
}

function drawCard(card, result, size) {
  const { pal } = app;
  const { norm } = prepareCountry(country());
  const { P } = result;
  const [mine, real, diff] = card.querySelectorAll('canvas');
  card.style.width = `${size + 18}px`; // or a long name would stretch it
  card.querySelector('.stack').style.height = `${size}px`;
  const t = fitTransform(bbox(P ? [...P, ...norm] : norm), size, Math.max(10, size * 0.07));
  const colour = colourOf(result);
  const line = (c, pts, stroke, fill) => {
    tracePath(c, pts, t);
    c.lineJoin = 'round';
    c.lineWidth = Math.max(2, size * 0.012);
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = stroke;
    c.stroke();
  };
  const base = setupCanvas(mine, size);
  drawGraticule(base, size, pal);
  if (P) line(base, P, colour, withAlpha(colour, 0.16));
  line(setupCanvas(real, size), norm, pal.real, pal.realFill);
  const d = setupCanvas(diff, size);
  if (P) {
    d.drawImage(difference(size, norm, P, t, pal.miss), 0, 0, size, size);
    d.drawImage(difference(size, P, norm, t, pal.extra), 0, 0, size, size);
  }
}

/** The biggest square cards that fit. */
function layout(n) {
  const { clientWidth: W, clientHeight: H } = $('reveal-wrap');
  let best = { size: 80, cols: 1 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.floor(Math.min((W - GAP * (cols - 1)) / cols - 18, (H - GAP * (rows - 1)) / rows - CARD_CHROME, 720));
    if (size > best.size) best = { size, cols };
  }
  return best;
}

function buildCards(grid) {
  const alone = app.game.players.length === 1;
  grid.className = 'cards';
  grid.replaceChildren(...app.game.results.map((r) => {
    const card = el('div', 'card');
    const head = el('div', 'card-head');
    const name = el('span', 'card-name');
    if (!alone) name.append(el('span', `dot p${r.colour + 1}`));
    name.append(alone ? T.yourDrawing : playerName(r));
    const score = el('span', 'card-score');
    score.append(el('span', '', '0'), el('small', '', ' /100'));
    head.append(name, score);
    const stack = el('div', 'stack');
    stack.setAttribute('aria-hidden', 'true');
    stack.append(el('canvas'), el('canvas', 'late'), el('canvas', 'later'));
    const foot = el('p', `card-foot${r.error ? ' warn' : ''}`, r.error ? T.errors[r.error] : T.parts(Math.round(r.iouPart * 100), Math.round(r.boundaryPart * 100)));
    if (r.peeked) foot.append(el('span', 'tag soft-tag', T.peeked(PEEK_COST)));
    if (r.newBest) foot.append(el('span', 'tag', T.newBest));
    card.append(head, stack, foot);
    return card;
  }));
}

function sizeCards() {
  const grid = $('reveal-grid');
  const { size, cols } = layout(app.game.results.length);
  grid.style.gridTemplateColumns = `repeat(${cols}, auto)`;
  [...grid.children].forEach((card, i) => drawCard(card, app.game.results[i], size));
}

function buildAnswers(grid) {
  grid.className = 'guessed';
  const list = el('ul', 'answers');
  list.append(...app.game.results.map((r) => {
    const li = el('li', r.correct ? 'right' : 'wrong');
    const who = el('span', 'grow');
    if (app.game.players.length > 1) who.append(el('span', `dot p${r.colour + 1}`), `${playerName(r)}: `);
    who.append(r.choice ? countryName(app.data.byName.get(r.choice)) : T.noAnswer);
    li.append(who, el('span', 'answer-note', `${r.correct ? '✓' : '✗'} ${T.answerTime(r.seconds.toFixed(1))}`), el('strong', '', String(r.score)));
    return li;
  }));
  const canvas = el('canvas', 'framed');
  canvas.setAttribute('aria-hidden', 'true');
  grid.replaceChildren(canvas, list);
}
function sizeAnswers() {
  const wrap = $('reveal-wrap');
  const list = $('reveal-grid').querySelector('.answers');
  const size = Math.max(100, Math.min(wrap.clientWidth, wrap.clientHeight - list.offsetHeight - GAP, 520));
  drawOutline($('reveal-grid').querySelector('canvas'), size, prepareCountry(country()).norm, app.pal, 0.1);
}

const draws = () => app.game.settings.game === 'draw';
const fit = () => { if (app.screen === 'reveal' && app.game) (draws() ? sizeCards : sizeAnswers)(); };
new ResizeObserver(fit).observe($('reveal-wrap'));

enter.reveal = () => {
  const { game } = app;
  const c = country();
  const name = countryName(c);
  $('reveal-round').textContent = roundLabel();
  $('reveal-country').textContent = name;
  showFlag($('reveal-flag'), c);
  $('reveal-capital').textContent = c.capital ? T.capitalIs(capitalName(c)) : '';
  $('reveal-legend').hidden = !draws();
  const last = game.round + 1 >= game.countries.length;
  $('btn-next').textContent = game.kind === 'practice' ? T.done : draws() && game.settings.pin ? T.pinCapital : last ? T.seeResults : T.nextRound;
  const grid = $('reveal-grid');
  if (draws()) {
    buildCards(grid);
    sizeCards();
    [...grid.children].forEach((card, i) => countUp(card.querySelector('.card-score span'), game.results[i].score));
    const top = Math.max(...game.results.map((r) => r.score));
    soundTimer = setTimeout(() => playSound(top > 0 ? 'reveal' : 'error', top), 600);
  } else {
    buildAnswers(grid);
    sizeAnswers();
  }
  say(`${name}. ${game.results.map((r) => (game.players.length > 1 ? `${playerName(r)}: ${r.score}` : T.score(r.score))).join(', ')}`);
  $('btn-next').focus({ preventScroll: true });
};
leave.reveal = () => {
  clearTimeout(soundTimer);
  frames.forEach(cancelAnimationFrame);
  frames.clear();
  $('reveal-grid').replaceChildren();
};
redraw.reveal = fit;

on('btn-next', () => {
  if (app.game.kind === 'practice') { leaveGame(); return; }
  nextStage(app.game);
  show();
});
