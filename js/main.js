// main.js
// Opens the app: words, theme, map, and whatever a link asked for.

import { app, applyTheme, closeDialog, enter, go, goBack, pausing, redraw, takeBack, $ } from './app.js';
import { playSound, setMusic, startAudio } from './audio.js';
import { buildCountries } from './countries.js';
import { backAction } from './navigation.js';
import { readChallenge, readDailyLink } from './game.js';
import { keepAwake, preventAccidents, watchTouches } from './phone.js';
import { T, language } from './text.js';
import * as Updates from './updates.js';
import { APP_VERSION } from './version.js';
import './screens/menu.js';
import './screens/setup.js';
import './screens/handoff.js';
import './screens/play.js';
import './screens/guess.js';
import './screens/reveal.js';
import './screens/pin.js';
import './screens/results.js';
import './screens/collection.js';
import { withIntro } from './screens/intro.js';
import { begin, today } from './screens/turns.js';

/* ---------- Words ---------- */
const phrase = (path) => path.split('.').reduce((words, key) => words[key], T);
document.documentElement.lang = language;
document.documentElement.dataset.version = APP_VERSION; // for errors.js
document.querySelectorAll('[data-t]').forEach((node) => { node.textContent = phrase(node.dataset.t); });
document.querySelectorAll('[data-label]').forEach((node) => node.setAttribute('aria-label', phrase(node.dataset.label)));

/* ---------- Buttons that are the same everywhere ---------- */
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', goBack));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeDialog));
document.querySelectorAll('[data-pause]').forEach((b) => b.addEventListener('click', () => pausing.pause()));
$('btn-pause-menu').addEventListener('click', () => { app.game = null; go('menu'); });
const LOUDER = '#choices button, #btn-done, #btn-pin'; // these have a sound of their own
document.addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest(LOUDER)) playSound('click'); });

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const action = backAction({ screen: app.screen, dialog: app.dialog });
  if (action !== 'exit') takeBack(action);
});
// Not on 'blur', which also fires for the developer tools or a click on another window.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (['playing', 'guessing'].includes(app.screen)) pausing.pause();
  } else if (app.screen === 'menu') {
    redrawMenu(); // it may be a new day
    Updates.lookForUpdate();
  }
});
const redrawMenu = () => { if (app.screen === 'menu') enter.menu(); };

/* ---------- Links from a friend ---------- */
function openLink() {
  const query = new URLSearchParams(location.search);
  if (!query.has('play') && !query.has('day')) return;
  const [play, day, beat] = ['play', 'day', 'beat'].map((k) => query.get(k));
  // Taken out of the address, so a reload doesn't start it again.
  history.replaceState(history.state, '', location.pathname);
  const name = app.settings.names[0];
  const game = play ? readChallenge(app.data, play, beat, name) : readDailyLink(app.data, day, beat, today(), name);
  if (game) withIntro(() => begin(game));
}

/* ---------- The map, then the flags ---------- */
async function load(file) {
  const answer = await fetch(file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return answer.json();
}
async function start() {
  $('load-error').hidden = $('btn-retry').hidden = true;
  try {
    const [map, flags] = await Promise.all([load('data/countries-110m.json'), load('data/flags.json')]);
    app.flags = Object.fromEntries(Object.entries(flags).map(([iso, svg]) => [iso, `data:image/svg+xml,${encodeURIComponent(svg)}`]));
    app.data = buildCountries(map, window.topojson);
  } catch (err) {
    $('load-error').textContent = T.loadError;
    $('load-error').hidden = $('btn-retry').hidden = false;
    return;
  }
  redrawMenu();
  openLink();
}
$('btn-retry').addEventListener('click', start);

matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
let resizing = 0;
window.addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { if (app.screen === 'intro') redraw.intro(); }, 80); });
window.addEventListener('app-broken', () => { keepAwake(0); setMusic(false); });

applyTheme();
preventAccidents();
watchTouches();
startAudio();
go('menu');
start();
Updates.startUpdates(redrawMenu);
