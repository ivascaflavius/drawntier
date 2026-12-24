// collection.js
// What's been gathered over time: high scores, the atlas and achievements.

import { app, choices, el, enter, on, openDialog, redraw, $ } from '../app.js';
import { ACHIEVEMENTS, achievementProgress } from '../achievements.js';
import { REGIONS } from '../countries.js';
import { drawThumb } from '../draw.js';
import { MASTERED_SCORE, clearScores, loadScores } from '../records.js';
import { prepareCountry } from '../scoring.js';
import { DIFFICULTIES, ROUNDS } from '../settings.js';
import { T, countryName } from '../text.js';
import { beginPractice } from './turns.js';

const named = (list, words) => list.map((v) => [v, words[v]]);
const bar = (share) => {
  const box = el('div', 'progress');
  const fill = el('span');
  fill.style.width = `${Math.min(100, share * 100)}%`;
  box.append(fill);
  return box;
};

/* ---------- High scores ---------- */
let filter = null;
let sure = false; // clearing takes two taps
const asSettings = (f) => ({ ...f, game: f.variant === 'guess' ? 'guess' : 'draw', input: f.variant });

const markText = (e) => (typeof e.tags === 'string' ? [e.tags] : [
  T.marks[e.marks?.clue], T.marks[e.marks?.assist], e.marks?.timer && T.timerMark(e.marks.timer),
]);
function renderScores() {
  const list = loadScores(asSettings(filter));
  $('hs-list').replaceChildren(...list.map((e, i) => {
    const li = el('li');
    const who = el('div', 'grow');
    who.append(el('span', 'r-name', e.name), el('span', 'r-sub', [e.date, T.players(e.players || 1), ...markText(e)].filter(Boolean).join(' · ')));
    li.append(el('span', 'rank', String(i + 1)), who, el('strong', 'r-total', String(e.score)));
    return li;
  }));
  $('hs-empty').hidden = list.length > 0;
  sure = false;
  $('btn-hs-clear').hidden = !list.length;
  $('btn-hs-clear').textContent = T.clearScores;
}
enter.highscores = () => {
  const s = app.settings;
  filter = { variant: s.game === 'guess' ? 'guess' : s.input, pin: s.pin, difficulty: s.difficulty, region: s.region, rounds: s.rounds };
  const bonus = el('div');
  const add = (box, key, options, label, wrap) => {
    if (wrap) box.classList.add('wrap');
    choices(box, options, () => filter[key], (v) => { filter[key] = v; bonus.hidden = filter.variant === 'guess'; renderScores(); }, label);
    return box;
  };
  $('hs-filters').replaceChildren(
    add(el('div'), 'variant', named(['classic', 'onestroke', 'guess'], T.options.variant), T.labels.game),
    add(bonus, 'pin', named([false, true], T.options.bonus), T.labels.bonus),
    add(el('div'), 'difficulty', named(DIFFICULTIES, T.options.difficulty), T.labels.difficulty),
    add(el('div'), 'region', named(REGIONS, T.options.region), T.labels.region, true),
    add(el('div'), 'rounds', ROUNDS.map((n) => [n, T.rounds(n)]), T.labels.rounds),
  );
  bonus.hidden = filter.variant === 'guess';
  renderScores();
};
on('btn-hs-clear', () => {
  if (!sure) { sure = true; $('btn-hs-clear').textContent = T.clearAsk; return; }
  clearScores(asSettings(filter));
  renderScores();
});

/* ---------- Atlas ---------- */
let region = 'world';
let chosen = null;
const entry = (c) => { const e = app.atlas[c.name]; return e?.best > 0 && e.thumb ? e : null; };

function renderAtlas() {
  const all = app.data.all.filter((c) => region === 'world' || c.region === region);
  const drawn = all.map(entry).filter(Boolean);
  const stat = (value, label) => { const d = el('div', 'stat'); d.append(el('strong', '', value), el('span', '', label)); return d; };
  $('atlas-stats').replaceChildren(
    stat(T.ofAll(drawn.length, all.length), T.atlasStats.drawn),
    stat(String(drawn.filter((e) => e.best >= MASTERED_SCORE).length), T.atlasStats.mastered),
    stat(drawn.length ? String(Math.round(drawn.reduce((s, e) => s + e.best, 0) / drawn.length)) : '–', T.atlasStats.average),
    bar(drawn.length / all.length),
  );
  const byName = [...all].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  $('atlas-grid').replaceChildren(...byName.map((c) => {
    const e = entry(c);
    const b = el('button', `a-tile${e ? '' : ' empty'}${e?.best >= MASTERED_SCORE ? ' mastered' : ''}`);
    b.type = 'button';
    const picture = e ? el('canvas') : el('span', 'a-none', '?');
    picture.setAttribute('aria-hidden', 'true');
    b.append(picture, el('span', 'a-name', countryName(c)), el('span', 'a-best', e ? String(e.best) : '–'));
    if (e) drawThumb(picture, 72, prepareCountry(c).norm, [[e.thumb, app.pal.accent]], app.pal);
    b.addEventListener('click', () => openCountry(c));
    return b;
  }));
}
function openCountry(c) {
  chosen = c;
  const e = entry(c);
  $('country-name').textContent = countryName(c);
  $('country-meta').textContent = e ? T.atlasDetail(e.best, e.plays) : T.atlasEmpty;
  const canvas = $('country-canvas');
  canvas.hidden = !e;
  if (e) drawThumb(canvas, Math.max(100, Math.min(280, Math.floor(innerWidth * 0.7), Math.floor(innerHeight * 0.4))), prepareCountry(c).norm, [[e.thumb, app.pal.accent]], app.pal);
  openDialog('country');
}
enter.atlas = () => {
  choices($('atlas-region'), named(REGIONS, T.options.region), () => region, (v) => { region = v; renderAtlas(); }, T.labels.region);
  renderAtlas();
};
redraw.atlas = renderAtlas;
on('btn-practise', () => beginPractice(chosen));

/* ---------- Achievements ---------- */
enter.achievements = () => {
  $('ach-title').textContent = `${T.achievements} ${T.ofAll(ACHIEVEMENTS.filter((a) => app.unlocked[a.id]).length, ACHIEVEMENTS.length)}`;
  let group = null;
  const rows = [];
  for (const { id, group: g } of ACHIEVEMENTS) {
    if (g !== group) { group = g; rows.push(el('h3', '', T.achievementGroups[g])); }
    const day = app.unlocked[id];
    const [title, text] = T.achievementList[id];
    const row = el('div', `ach${day ? ' done' : ''}`);
    const star = el('span', 'ach-star', day ? '★' : '☆');
    star.setAttribute('aria-hidden', 'true');
    const body = el('div', 'grow');
    body.append(el('strong', '', title), el('p', 'small', text));
    const progress = achievementProgress(id, app.atlas, app.data, app.stats);
    if (day) body.append(el('p', 'small soft', T.unlockedOn(day)));
    else if (progress) body.append(bar(progress[0] / progress[1]), el('p', 'small soft', T.ofAll(Math.min(...progress), progress[1])));
    row.append(star, body);
    rows.push(row);
  }
  $('ach-list').replaceChildren(...rows);
};
