// intro.js
// Three steps shown before the first game.

import { app, enter, go, leave, on, redraw, reducedMotion, $ } from '../app.js';
import { drawGraticule, setupCanvas, tracePath } from '../draw.js';
import { bbox, fitTransform, resampleClosed } from '../geometry.js';
import { prepareCountry } from '../scoring.js';
import { store } from '../store.js';
import { T } from '../text.js';

let then = null;
let step = 0;
let frame = 0;

/** Runs `fn` straight away, or after the intro if it hasn't been seen. */
export function withIntro(fn) {
  if (store.get('introSeen', false)) { fn(); return; }
  showIntro(fn);
}
export function showIntro(fn) { then = fn; go('intro'); }

const wobbly = (pts) => pts.map(([x, y], i) => {
  const t = (i / pts.length) * Math.PI * 2;
  return [x + 0.05 * Math.sin(3 * t + 1) + 0.03 * Math.sin(7 * t), y + 0.05 * Math.cos(4 * t) + 0.025 * Math.sin(9 * t + 2)];
});

function draw() {
  cancelAnimationFrame(frame);
  const { pal } = app;
  const size = Math.max(120, Math.min(260, Math.floor(innerWidth * 0.62), Math.floor(innerHeight * 0.32)));
  const c = setupCanvas($('intro-canvas'), size);
  const real = prepareCountry(app.data.byIso.get('fr')).norm;
  const drawing = wobbly(resampleClosed(real, 160));
  const t = fitTransform(bbox([...real, ...drawing]), size, size * 0.12);
  const paint = (progress) => {
    drawGraticule(c, size, pal);
    c.lineJoin = c.lineCap = 'round';
    c.lineWidth = Math.max(2.5, size * 0.014);
    if (step === 0) {
      c.fillStyle = pal.ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${Math.round(size * 0.14)}px Fraunces, Georgia, serif`;
      c.fillText(T.introExample, size / 2, size / 2);
      return;
    }
    tracePath(c, drawing.slice(0, Math.max(2, Math.floor(drawing.length * progress))), t, step === 2);
    c.strokeStyle = pal.accent;
    c.stroke();
    if (step < 2) return;
    tracePath(c, real, t);
    c.fillStyle = pal.realFill;
    c.fill();
    c.strokeStyle = pal.real;
    c.stroke();
    c.fillStyle = pal.accent;
    c.font = `700 ${Math.round(size * 0.12)}px Fraunces, Georgia, serif`;
    c.textAlign = 'right';
    c.textBaseline = 'top';
    c.fillText('78', size * 0.96, size * 0.03);
  };
  if (step !== 1 || reducedMotion()) { paint(1); return; }
  const start = performance.now();
  const loop = (now) => {
    if (document.querySelector('.broken')) return;
    paint(Math.min(1, (((now - start) % 2600) + 2600) % 2600 / 2000));
    frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);
}

function render() {
  const [title, text] = T.intro[step];
  $('intro-title').textContent = title;
  $('intro-text').textContent = text;
  $('intro-step').textContent = T.introStep(step + 1, T.intro.length);
  $('btn-intro-next').textContent = step === T.intro.length - 1 ? T.letsPlay : T.next;
  draw();
  document.fonts?.load('700 20px Fraunces', T.introExample).then(() => { if (app.screen === 'intro' && step === 0) draw(); }, () => {});
}

function finish() {
  store.set('introSeen', true);
  const fn = then || (() => go('menu'));
  then = null;
  fn();
}

enter.intro = () => { step = 0; render(); };
leave.intro = () => cancelAnimationFrame(frame);
redraw.intro = draw;
on('btn-intro-next', () => { if (step < T.intro.length - 1) { step++; render(); } else finish(); });
on('btn-intro-skip', finish);
