// clock.js
// Time within a turn: the timer, the seconds to memorise, how fast a guess was.
// It stops while the game is paused.

import { app, openDialog, pausing, whenClosed, $ } from './app.js';
import { playSound } from './audio.js';

const clock = { running: false, held: false, elapsed: 0, last: 0, limit: 0, frame: 0, tick: null, end: null };

function step(now) {
  if (!clock.running) return;
  clock.elapsed += Math.max(0, now - clock.last) / 1000;
  clock.last = now;
  clock.tick?.(clock.elapsed);
  if (clock.limit && clock.elapsed >= clock.limit) {
    clock.running = false;
    clock.end?.();
  } else clock.frame = requestAnimationFrame(step);
}
function run() {
  clock.running = true;
  clock.held = false;
  clock.last = performance.now();
  clock.frame = requestAnimationFrame(step);
}

/** A limit of 0 only counts up. */
export function startClock(limit, tick, end) {
  cancelAnimationFrame(clock.frame);
  Object.assign(clock, { elapsed: 0, limit, tick, end });
  tick?.(0);
  run();
}
export function stopClock() {
  clock.running = false;
  clock.held = false;
  cancelAnimationFrame(clock.frame);
}
export const elapsed = () => clock.elapsed;

/* ---------- Pause ---------- */
const beforePause = [];
/** Something to finish first, such as a line being drawn. */
export const onPause = (fn) => beforePause.push(fn);

pausing.pause = () => {
  if (!app.game || app.dialog) return;
  if (clock.running) {
    clock.running = false;
    clock.held = true;
    cancelAnimationFrame(clock.frame);
  }
  beforePause.forEach((fn) => fn());
  // What's on the map is hidden, or pausing would be extra time to look.
  document.body.classList.add('is-paused');
  openDialog('pause');
};
whenClosed('pause', () => {
  document.body.classList.remove('is-paused');
  if (clock.held) run();
});

let lastSecond = -1;
export function showTime(id, limit, seconds) {
  const t = $(id);
  const left = Math.max(0, Math.ceil(limit - seconds));
  t.textContent = `0:${String(left).padStart(2, '0')}`;
  t.classList.toggle('warn', left <= 5);
  if (left <= 5 && left > 0 && left !== lastSecond) playSound('tick');
  lastSecond = left;
}
