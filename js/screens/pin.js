// pin.js
// The capital bonus: where on the real outline is it? Players pin one after
// another without seeing each other's, then everything is shown.

import { app, el, enter, leave, on, redraw, say, $ } from '../app.js';
import { playSound } from '../audio.js';
import { capitalPoint, scorePin } from '../clues.js';
import { drawOutline } from '../draw.js';
import { addPin, nextStage, pinOrder } from '../game.js';
import { prepareCountry } from '../scoring.js';
import { T, capitalName, countryName, playerName } from '../text.js';
import { achieve, colourOf, country, roundLabel, save, show, showPlayer } from './turns.js';

const canvas = $('pin-canvas');
let t = null;     // from the outline's units to pixels
let size = 0;
let point = null; // the pin being placed, in the outline's units
const KEY_STEP = 0.02; // of the map's side, for each arrow key

/** Who hasn't pinned yet, or nobody. */
const next = () => pinOrder(app.game).find((p) => !p.pins[app.game.round]);

function mark(c, [x, y], colour, label) {
  const px = x * t.scale + t.ox, py = y * t.scale + t.oy;
  const r = Math.max(7, size * 0.02);
  c.beginPath();
  c.moveTo(px, py);
  c.bezierCurveTo(px - r * 1.6, py - r * 1.8, px - r * 1.1, py - r * 3.4, px, py - r * 3.4);
  c.bezierCurveTo(px + r * 1.1, py - r * 3.4, px + r * 1.6, py - r * 1.8, px, py);
  c.fillStyle = colour;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = app.pal.paper;
  c.stroke();
  if (!label) return;
  c.fillStyle = app.pal.paper;
  c.font = `700 ${Math.round(r * 1.3)}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(label, px, py - r * 2.15);
}

function draw() {
  if (app.screen !== 'pin') return;
  const { pal, game } = app;
  const wrap = $('pin-wrap');
  size = Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight));
  if (size <= 0) return;
  t = drawOutline(canvas, size, prepareCountry(country()).norm, pal);
  const c = canvas.getContext('2d');
  const now = next();
  if (now) { if (point) mark(c, point, colourOf(now)); return; }
  const [x, y] = capitalPoint(country());
  const px = x * t.scale + t.ox, py = y * t.scale + t.oy;
  game.players.forEach((p) => {
    const { at } = p.pins[game.round];
    c.beginPath();
    c.setLineDash([5, 5]);
    c.moveTo(at[0] * t.scale + t.ox, at[1] * t.scale + t.oy);
    c.lineTo(px, py);
    c.lineWidth = 2;
    c.strokeStyle = colourOf(p);
    c.stroke();
    c.setLineDash([]);
  });
  game.players.forEach((p) => mark(c, p.pins[game.round].at, colourOf(p), game.players.length > 1 ? String(p.colour + 1) : ''));
  c.beginPath();
  c.arc(px, py, Math.max(5, size * 0.013), 0, Math.PI * 2);
  c.fillStyle = pal.real;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = pal.ink;
  c.stroke();
}
new ResizeObserver(draw).observe($('pin-wrap'));

function render() {
  const { game } = app;
  const now = next();
  const several = game.players.length > 1;
  const capital = capitalName(country());
  $('pin-round').textContent = roundLabel();
  $('pin-player').hidden = !now;
  if (now) showPlayer($('pin-player'), now);
  $('pin-title').textContent = now ? T.whereIs(capital) : `${capital}, ${countryName(country())}`;
  const hint = now ? (several ? `${T.pinTurn(playerName(now))}. ${T.pinHint}` : T.pinHint) : '';
  $('pin-hint').textContent = point ? '' : hint;
  const list = $('pin-results');
  list.hidden = !!now;
  if (!now) {
    list.replaceChildren(...game.players.map((p) => {
      const li = el('li');
      const who = el('span', 'grow');
      if (several) who.append(el('span', `dot p${p.colour + 1}`), playerName(p));
      const pin = p.pins[game.round];
      li.append(who, el('strong', '', T.pinResult(pin.km, pin.points)));
      if (!several) who.textContent = capital;
      return li;
    }));
  }
  const last = game.round + 1 >= game.countries.length;
  $('btn-pin').textContent = now ? T.placePin : last ? T.seeResults : T.nextRound;
  $('btn-pin').disabled = !!now && !point;
  draw();
}

function place(x, y) {
  point = [(Math.min(size, Math.max(0, x)) - t.ox) / t.scale, (Math.min(size, Math.max(0, y)) - t.oy) / t.scale];
  render();
}
let held = null;
const from = (e) => { const r = canvas.getBoundingClientRect(); place(e.clientX - r.left, e.clientY - r.top); };
canvas.addEventListener('pointerdown', (e) => {
  if (!next() || held !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
  held = e.pointerId;
  try { canvas.setPointerCapture(held); } catch (err) { /* it still works inside the map */ }
  playSound('pin');
  from(e);
});
canvas.addEventListener('pointermove', (e) => { if (e.pointerId === held && next()) from(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, (e) => { if (e.pointerId === held) held = null; });
canvas.addEventListener('keydown', (e) => {
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!move || !next()) return;
  e.preventDefault();
  const x = point ? point[0] * t.scale + t.ox : size / 2, y = point ? point[1] * t.scale + t.oy : size / 2;
  place(x + move[0] * size * KEY_STEP, y + move[1] * size * KEY_STEP);
});

on('btn-pin', () => {
  const { game } = app;
  const now = next();
  if (!now) { nextStage(game); show(); return; }
  if (!point) return;
  const result = scorePin(country(), point);
  addPin(now, game.round, { at: point.map((v) => Math.round(v * 1000) / 1000), ...result });
  point = null;
  held = null;
  save();
  achieve({ type: 'pin', points: result.points });
  render();
  if (next()) { playSound('turn'); return; }
  const top = Math.max(...game.players.map((p) => p.pins[game.round].points));
  playSound(top > 0 ? 'right' : 'wrong');
  say(game.players.map((p) => `${game.players.length > 1 ? `${playerName(p)}: ` : ''}${T.pinResult(p.pins[game.round].km, p.pins[game.round].points)}`).join('. '));
});

enter.pin = () => { point = null; held = null; render(); };
leave.pin = () => { point = null; };
redraw.pin = draw;
