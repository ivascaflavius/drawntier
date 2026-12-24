// menu.js
// The main menu, Settings, How to play and About.

import { app, applyTheme, choices, el, enter, go, on, openDialog, $ } from '../app.js';
import { ACHIEVEMENTS } from '../achievements.js';
import { playSound, updateSound } from '../audio.js';
import { loadScores } from '../records.js';
import { THEMES, getPrefs, savePrefs } from '../settings.js';
import { LANGUAGES, T, language } from '../text.js';
import * as Updates from '../updates.js';
import { APP_VERSION } from '../version.js';
import { showIntro, withIntro } from './intro.js';
import { comboLabel, daysInARow, readDaily, showMessage } from './results.js';
import { beginDaily, beginNormal, carryOn, savedGame, today } from './turns.js';

const PROFILE = 'https://github.com/ivascaflavius';
const SOURCE = `${PROFILE}/border-line`;

/* ---------- Menu ---------- */
enter.menu = () => {
  const ready = !!app.data;
  ['btn-quick', 'btn-daily', 'btn-new', 'btn-atlas', 'btn-achievements', 'btn-help-intro'].forEach((id) => { $(id).disabled = !ready; });
  $('quick-title').textContent = ready ? T.play : T.loading;
  $('update').hidden = !Updates.updateReady(); // only here, so it never interrupts a game
  // Asked for only once somebody has played.
  $('btn-install').hidden = !(Updates.canInstall() && app.stats.games > 0);
  const best = loadScores(app.settings)[0];
  $('tile-highscores').textContent = best ? T.best(best.score) : T.noScores;
  if (!ready) return;

  const waiting = savedGame();
  $('btn-continue').hidden = !waiting;
  $('btn-quick').classList.toggle('primary', !waiting);
  if (waiting) $('continue-sub').textContent = [T.roundOf(waiting.round + 1, waiting.countries.length), T.players(waiting.players.length)].join(' · ');
  const s = app.settings;
  $('quick-sub').textContent = [comboLabel(s), s.players > 1 && T.players(s.players)].filter(Boolean).join(' · ');
  const daily = readDaily();
  $('daily-sub').textContent = daily.last === today() ? T.dailyDone(daily.score, daysInARow()) : T.dailyNew;
  $('tile-atlas').textContent = T.ofAll(app.data.all.filter((c) => app.atlas[c.name]?.best > 0).length, app.data.all.length);
  $('tile-achievements').textContent = T.ofAll(ACHIEVEMENTS.filter((a) => app.unlocked[a.id]).length, ACHIEVEMENTS.length);
};
on('btn-continue', carryOn);
on('btn-quick', () => withIntro(beginNormal));
on('btn-daily', () => withIntro(beginDaily));
on('btn-new', () => go('setup'));
for (const screen of ['atlas', 'achievements', 'highscores', 'help', 'about']) on(`btn-${screen}`, () => go(screen));
on('btn-help-intro', () => showIntro(() => go('help')));
on('btn-update', async () => { if (!await Updates.switchToUpdate()) showMessage(T.update, T.otherTab); });
on('btn-install', () => { if (Updates.isApple()) showMessage(T.install, T.installApple); else Updates.install(); });

/* ---------- Settings ---------- */
const syncMute = () => document.querySelectorAll('.mute').forEach((b) => b.setAttribute('aria-pressed', String(getPrefs().muted)));
function toggleMute() {
  savePrefs({ muted: !getPrefs().muted });
  updateSound();
  syncMute();
}
function field(label, ...parts) {
  const f = el('div', 'field');
  f.append(el('div', 'label', label), ...parts);
  return f;
}
function volume(id) {
  const row = el('label', 'volume');
  const slider = Object.assign(el('input'), { type: 'range', min: 0, max: 100, step: 5, value: getPrefs()[id] });
  slider.addEventListener('input', () => { savePrefs({ [id]: Number(slider.value) }); updateSound(); });
  slider.addEventListener('change', () => { if (id === 'sound') playSound('right'); });
  row.append(el('span', '', T.volumes[id]), slider);
  return row;
}
function buildSettings() {
  const languages = el('div');
  choices(languages, Object.entries(LANGUAGES), () => language, (v) => { savePrefs({ language: v }); location.reload(); }, T.labels.language);
  const themes = el('div');
  choices(themes, THEMES.map((v) => [v, T.options.theme[v]]), () => getPrefs().theme, (v) => { savePrefs({ theme: v }); applyTheme(); }, T.labels.theme);
  const mute = el('button', 'btn mute', T.mute);
  mute.type = 'button';
  $('settings-fields').replaceChildren(field(T.labels.language, languages), field(T.labels.theme, themes), volume('sound'), volume('music'), mute);
}
buildSettings();
document.querySelectorAll('.mute').forEach((b) => b.addEventListener('click', toggleMute));
syncMute();
on('btn-settings', () => openDialog('settings'));

/* ---------- How to play, About ---------- */
const paragraph = (text, cls = '') => el('p', cls, text);
function link(text, href, cls = '') {
  const a = el('a', cls, text);
  Object.assign(a, { href, target: '_blank', rel: 'noopener' });
  return a;
}
$('help-text').append(...T.helpText.flatMap(([title, parts]) => [el('h3', '', title), ...parts.map((p) => paragraph(p))]));

const credits = el('ul');
credits.append(...T.credits.map(([name, what, href]) => {
  const li = el('li');
  li.append(link(name, href), `: ${what}`);
  return li;
}));
const links = el('div', 'links');
links.append(link(T.profile, PROFILE, 'btn'), link(T.source, SOURCE, 'btn'));
$('about-text').append(
  paragraph(T.author), links, paragraph(T.privacy), paragraph(T.neutral),
  el('h3', '', T.creditsTitle), credits, paragraph(T.license), paragraph(T.version(APP_VERSION), 'soft'),
);
