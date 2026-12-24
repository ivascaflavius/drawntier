// app.js
// What the app is showing, and the one place that changes it. Each screen adds
// its own way in and out to `enter` and `leave`.

import { playSound, setMusic } from './audio.js';
import { readPalette } from './draw.js';
import { getPrefs, readSettings } from './settings.js';
import { loadAtlas } from './records.js';
import { store, isRecord } from './store.js';
import { createNavigation } from './navigation.js';
import { keepAwake } from './phone.js';
import { T } from './text.js';

const saved = (key, fallback) => { const v = store.get(key, null); return isRecord(v) ? v : fallback; };

export const app = {
  screen: null,
  dialog: null,
  data: null,       // countries, once the map has arrived
  flags: null,      // pictures by country code, once they have
  game: null,
  settings: readSettings(store.get('settings', null)),
  atlas: loadAtlas(),
  unlocked: saved('achievements', {}),
  stats: { dailies: 0, games: 0, ...saved('stats', {}) },
  pal: null,        // the theme's colours, for canvases
};

export const $ = (id) => document.getElementById(id);
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
export const on = (id, fn) => $(id).addEventListener('click', fn);
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Screens ---------- */
export const enter = {};
export const leave = {};
/** Draws the canvases of a screen again, after a new size or theme. */
export const redraw = {};
/** Where Back leads, for screens that don't simply return to the menu. */
export const backTo = {};

const IN_A_TURN = ['playing', 'guessing', 'pin'];

function settle() {
  keepAwake(app.game && !app.dialog ? 5 : 0);
  // Through the whole game, so it doesn't stop and start with every drawing.
  setMusic(!!app.game && app.dialog !== 'pause');
  navigation.refresh();
}

export function go(next) {
  if (app.dialog) hideDialog();
  document.body.classList.remove('is-paused');
  leave[app.screen]?.();
  app.screen = next;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${next}`));
  const screen = $(`screen-${next}`);
  screen.querySelectorAll('.scroll').forEach((s) => { s.scrollTop = 0; });
  document.activeElement?.blur();
  enter[next]?.();
  // Start Tab, and screen readers, at the top of the new screen.
  if (app.screen === next && !screen.contains(document.activeElement)) screen.focus({ preventScroll: true });
  $('toasts').classList.toggle('low', next === 'reveal');
  if (IN_A_TURN.includes(next)) $('toasts').replaceChildren();
  announce([]);
  settle();
}
export const goBack = () => go(backTo[app.screen]?.() || 'menu');

/* ---------- Dialogs: one at a time, on top of a screen ---------- */
let opener = null;
const onClose = {};
/** What to do when a dialog closes without a choice. */
export const whenClosed = (name, fn) => { onClose[name] = fn; };

export function openDialog(name) {
  if (app.dialog) hideDialog();
  opener = document.activeElement;
  app.dialog = name;
  const overlay = $(`dialog-${name}`);
  overlay.hidden = false;
  $('app').inert = true;
  overlay.querySelectorAll('.scroll').forEach((s) => { s.scrollTop = 0; });
  (overlay.querySelector('[data-first]') || overlay.querySelector('button')).focus({ preventScroll: true });
  settle();
}
function hideDialog() {
  $(`dialog-${app.dialog}`).hidden = true;
  $('app').inert = false;
  app.dialog = null;
}
export function closeDialog() {
  const name = app.dialog;
  if (!name) return;
  hideDialog();
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  onClose[name]?.();
  settle();
}

/* ---------- Back ---------- */
export const pausing = { pause: () => {} }; // clock.js fills this in
const navigation = createNavigation({
  where: () => ({ screen: app.screen, dialog: app.dialog }),
  act: takeBack,
});
export function takeBack(action) {
  if (action === 'pause') pausing.pause();
  else if (action === 'back') goBack();
  else closeDialog();
}

/* ---------- Theme ---------- */
export function applyTheme() {
  const { theme } = getPrefs();
  const root = document.documentElement;
  if (theme === 'auto') delete root.dataset.theme;
  else root.dataset.theme = theme;
  app.pal = readPalette();
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  redraw[app.screen]?.();
}

/* ---------- Small messages ---------- */
/** For screen readers. The line is always in the page and only its text changes. */
export const say = (text) => { $('said').textContent = text; };

export function toast(title, text) {
  const t = el('div', 'toast');
  t.append(el('strong', '', title), el('span', '', text));
  $('toasts').append(t);
  say(`${title}: ${text}`);
  setTimeout(() => t.classList.add('out'), 3600);
  setTimeout(() => t.remove(), 4000);
}
const waiting = [];
let announcing = 0;
/** Achievements, one after another, and never in the middle of a turn. */
export function announce(ids) {
  waiting.push(...ids);
  clearTimeout(announcing);
  announcing = setTimeout(function next() {
    if (!waiting.length || IN_A_TURN.includes(app.screen)) return; // go() asks again
    playSound('achievement');
    toast(T.unlocked, T.achievementList[waiting.shift()][0]);
    announcing = setTimeout(next, 1400);
  }, 500);
}

/* ---------- Choices in a row ---------- */
/** Fills `box` with one button for each option. `read` gives the chosen value, `pick` changes it. */
export function choices(box, options, read, pick, label) {
  box.classList.add('seg');
  box.setAttribute('role', 'group');
  if (label) box.setAttribute('aria-label', label);
  const sync = () => box.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === read())));
  box.replaceChildren(...options.map(([value, text]) => {
    const b = el('button', '', text);
    b.type = 'button';
    b.addEventListener('click', () => { pick(value); sync(); });
    return b;
  }));
  sync();
  return sync;
}
