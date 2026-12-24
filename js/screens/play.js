// play.js
// Drawing: the map, the lines on it, and handing them in.

import { app, enter, leave, on, redraw, say, $ } from '../app.js';
import { playSound } from '../audio.js';
import { onPause, showTime, startClock, stopClock } from '../clock.js';
import { PEEK_COST } from '../clues.js';
import { neighbourContext } from '../countries.js';
import { drawGraticule, pixelRatio, tracePath, withAlpha } from '../draw.js';
import { addTurn } from '../game.js';
import { bbox, fitTransform } from '../geometry.js';
import { recordAtlas, saveAtlas } from '../records.js';
import { MEMORISE_SECONDS, MIN_INPUT_POINTS, ONE_STROKE_MIN_LENGTH, prepareCountry, scoreDrawing } from '../scoring.js';
import { T, capitalName, countryName } from '../text.js';
import { achieve, clue, colourOf, country, player, roundLabel, save, show, showFlag, showPlayer, today } from './turns.js';

const canvas = $('play-canvas');
const ctx = canvas.getContext('2d');
let side = 0;             // of the square map, in CSS pixels
let ratio = 1;
let strokes = [];         // lists of [x, y] from 0 to 1
let active = null;        // the finger, pen or mouse button that's drawing
let penSeen = false;      // with a pen in use, a resting palm is ignored
let submitted = false;
let peeked = false;
let phase = 'draw';       // memorise | draw
let queued = false;
let hintTimer = 0;
let neighbours = null;    // the land around, drawn once

/* ---------- The picture ---------- */
function resize() {
  const wrap = $('play-wrap');
  const s = Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight));
  if (s <= 0) return;
  if (s !== side || ratio !== pixelRatio()) {
    neighbours = null;
    side = s;
    ratio = pixelRatio();
    canvas.style.width = canvas.style.height = `${s}px`;
    canvas.width = canvas.height = Math.round(s * ratio);
  }
  render();
}
new ResizeObserver(() => { if (app.screen === 'playing') resize(); }).observe($('play-wrap'));

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}

function neighbourLayer() {
  if (neighbours) return neighbours;
  neighbours = document.createElement('canvas');
  neighbours.width = neighbours.height = canvas.width;
  const c = neighbours.getContext('2d');
  c.scale(ratio, ratio);
  c.lineJoin = 'round';
  c.lineWidth = 1.2;
  c.fillStyle = app.pal.land;
  c.strokeStyle = app.pal.landEdge;
  for (const ring of neighbourContext(country(), app.data.land).rings) {
    tracePath(c, ring, { scale: side, ox: 0, oy: 0 });
    c.fill();
    c.stroke();
  }
  return neighbours;
}

function render() {
  if (!side || app.screen !== 'playing') return;
  const { pal, game } = app;
  const lw = Math.max(3, side * 0.008);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawGraticule(ctx, side, pal);
  ctx.lineCap = ctx.lineJoin = 'round';
  if (phase === 'memorise') {
    const { norm } = prepareCountry(country());
    tracePath(ctx, norm, fitTransform(bbox(norm), side, side * 0.14));
    ctx.fillStyle = pal.realFill;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = pal.real;
    ctx.stroke();
    return;
  }
  if (game.settings.assist === 'neighbours') ctx.drawImage(neighbourLayer(), 0, 0, side, side);
  if (!strokes.length) return;
  const colour = colourOf(player());
  const at = (p) => [p[0] * side, p[1] * side];
  if (game.settings.input === 'classic') {
    // How the lines will be joined, and closed.
    ctx.save();
    ctx.setLineDash([lw * 1.5, lw * 2]);
    ctx.lineWidth = lw * 0.6;
    ctx.strokeStyle = withAlpha(colour, 0.5);
    ctx.beginPath();
    strokes.forEach((s, i) => {
      const next = strokes[i + 1] || (active ? null : strokes[0]);
      if (!next) return;
      ctx.moveTo(...at(s.at(-1)));
      ctx.lineTo(...at(next[0]));
    });
    ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = ctx.fillStyle = colour;
  ctx.lineWidth = lw;
  for (const s of strokes) {
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(...at(s[0]), lw / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      tracePath(ctx, s, { scale: side, ox: 0, oy: 0 }, false);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(...at(strokes[0][0]), lw * 1.1, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(2, lw * 0.4);
  ctx.strokeStyle = pal.ink;
  ctx.stroke();
}

/* ---------- Words and buttons ---------- */
function usualHint() {
  if (strokes.length || phase !== 'draw') return '';
  return app.game.settings.assist === 'neighbours' ? T.drawHints.neighbours : T.drawHints[app.game.settings.input];
}
function hint(text, warn = false) {
  const h = $('play-hint');
  h.textContent = text;
  h.classList.toggle('warn', warn);
  clearTimeout(hintTimer);
  if (warn) { say(text); hintTimer = setTimeout(() => hint(usualHint()), 3000); }
}
function updateButtons() {
  const classic = app.game.settings.input === 'classic';
  $('btn-undo').hidden = $('btn-done').hidden = !classic;
  // One Stroke has nothing to clear: lifting hands the drawing in.
  $('btn-clear').hidden = !classic;
  ['btn-undo', 'btn-clear', 'btn-done'].forEach((id) => { $(id).disabled = !strokes.length || !!active || phase !== 'draw'; });
  $('btn-peek').hidden = clue() === 'name' || peeked;
  $('btn-peek').disabled = !!active;
}
function showPrompt() {
  const c = country();
  const known = clue() === 'name' || peeked;
  $('play-prompt').textContent = known ? T.draw : clue() === 'capital' ? T.drawCapital : T.drawFlag;
  $('play-country').textContent = known ? countryName(c) : clue() === 'capital' ? capitalName(c) : '';
  if (clue() === 'flag') showFlag($('play-flag'), c, peeked ? T.flagOf(countryName(c)) : T.flagAlt);
  else $('play-flag').hidden = true;
}

/* ---------- Drawing ---------- */
let rect = null;
const toMap = (e) => [
  Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
  Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
];
const letGo = () => {
  if (active) try { canvas.releasePointerCapture(active.id); } catch (err) { /* already gone */ }
  active = null;
};

canvas.addEventListener('pointerdown', (e) => {
  if (submitted || phase !== 'draw' || app.dialog) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'touch' && penSeen) return;
  if (active) {
    // The palm came first, now the pen.
    if (e.pointerType !== 'pen' || active.type !== 'touch') return;
    strokes.pop();
    letGo();
  }
  if (e.pointerType === 'pen') penSeen = true;
  e.preventDefault();
  rect = canvas.getBoundingClientRect();
  active = { id: e.pointerId, type: e.pointerType };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* it still works inside the map */ }
  strokes.push([toMap(e)]);
  playSound('pen');
  hint('');
  updateButtons();
  schedule();
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== active?.id) return;
  e.preventDefault();
  const all = e.getCoalescedEvents?.();
  const s = strokes.at(-1);
  for (const one of all?.length ? all : [e]) {
    const p = toMap(one), q = s.at(-1);
    if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 0.0008) s.push(p);
  }
  schedule();
});
const strokeLength = (s) => s.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0), 0);

function endStroke(cancelled) {
  if (!active) return;
  letGo();
  if (app.game.settings.input === 'onestroke') {
    const s = strokes.at(-1);
    if (!cancelled && s.length >= MIN_INPUT_POINTS && strokeLength(s) >= ONE_STROKE_MIN_LENGTH) { render(); submit(); return; }
    strokes = [];
    playSound('error');
    hint(cancelled ? T.interrupted : T.tooShort, true);
  }
  updateButtons();
  schedule();
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, (e) => { if (e.pointerId === active?.id) endStroke(type !== 'pointerup'); });
}
// Safari starts scrolling or selecting without this.
canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
onPause(() => endStroke(true));

on('btn-undo', () => { strokes.pop(); if (!strokes.length) penSeen = false; hint(usualHint()); updateButtons(); render(); });
on('btn-clear', () => { strokes = []; penSeen = false; hint(usualHint()); updateButtons(); render(); });
on('btn-done', () => { if (strokes.length && !active) submit(); });
on('btn-peek', () => {
  peeked = true;
  showPrompt();
  updateButtons();
  say(countryName(country()));
});

/* ---------- Handing in ---------- */
function submit(timeUp = false) {
  if (submitted) return;
  submitted = true;
  stopClock();
  playSound('submit');
  const c = country();
  const { settings: s } = app.game;
  const result = scoreDrawing(strokes, c);
  const newBest = !!result.P && recordAtlas(app.atlas, c.name, result.score, result.P, today()) && app.atlas[c.name].plays > 1;
  saveAtlas(app.atlas);
  const event = { type: 'drawing', score: result.score, input: s.input, assist: s.assist, timer: s.timer, clue: clue(), peeked, country: c.name };
  addTurn(app.game, {
    score: Math.max(0, result.score - (peeked ? PEEK_COST : 0)),
    peeked,
    P: result.P,
    error: timeUp && result.error === 'empty' ? 'timeUp' : result.error,
    iouPart: result.iouPart ?? 0,
    boundaryPart: result.boundaryPart ?? 0,
    newBest,
  });
  save(); // before the pause for the eye, so a reload can't undo it
  if (result.P) achieve(event);
  const { game } = app;
  setTimeout(() => { if (app.game === game && app.screen === 'playing') show(); }, s.input === 'onestroke' ? 150 : 0);
}

function beginDrawing() {
  phase = 'draw';
  $('memorise').hidden = true;
  hint(usualHint());
  updateButtons();
  render();
  const { timer } = app.game.settings;
  // At the end, whatever has been drawn counts.
  if (timer) startClock(timer, (t) => showTime('play-timer', timer, t), () => { letGo(); submit(true); });
  else stopClock();
}

enter.playing = () => {
  strokes = [];
  letGo();
  penSeen = submitted = peeked = false;
  neighbours = null;
  const { settings: s } = app.game;
  phase = s.assist === 'memorise' ? 'memorise' : 'draw';
  showPlayer($('play-player'), player());
  $('play-round').textContent = roundLabel();
  $('btn-peek').textContent = T.peekFor(PEEK_COST);
  showPrompt();
  $('play-timer').hidden = !s.timer;
  if (s.timer) showTime('play-timer', s.timer, 0);
  updateButtons();
  hint('');
  resize();
  if (phase === 'draw') { beginDrawing(); return; }
  $('memorise').hidden = false;
  startClock(MEMORISE_SECONDS, (t) => { $('memorise-count').textContent = String(Math.max(1, Math.ceil(MEMORISE_SECONDS - t))); }, beginDrawing);
};
leave.playing = () => {
  stopClock();
  letGo();
  clearTimeout(hintTimer);
  $('memorise').hidden = true;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height); // the next player shouldn't see it flash by
};
redraw.playing = () => { neighbours = null; render(); };
