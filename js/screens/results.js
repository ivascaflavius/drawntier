// results.js
// The end of a game: totals, records, and sending it to a friend.

import { app, el, enter, on, openDialog, redraw, toast, $ } from '../app.js';
import { playSound } from '../audio.js';
import { NO_DAYS, finishDay, isDay, streakOn } from '../daily.js';
import { drawThumb } from '../draw.js';
import { challengeCode, createDaily, createGame, maxTotal, ranking, roundPoints } from '../game.js';
import { addScores, hasPin, loadScores, variantOf } from '../records.js';
import { prepareCountry } from '../scoring.js';
import { share } from '../share.js';
import { isRecord, store } from '../store.js';
import { T, countryName, playerName } from '../text.js';
import { achieve, begin, colourOf, leaveGame, today } from './turns.js';

const THUMB = 88;

/** "Classic · Easy · 5 rounds" */
export const comboLabel = (s) => [
  T.options.variant[variantOf(s)], T.options.difficulty[s.difficulty], s.region !== 'world' && T.options.region[s.region],
  T.rounds(s.rounds), hasPin(s) && T.options.bonus.true,
].filter(Boolean).join(' · ');

/* ---------- Today's five ---------- */
export function readDaily() {
  const d = store.get('daily', null);
  return isRecord(d) && isDay(d.last) && Number.isInteger(d.streak) && Number.isFinite(d.score) ? d : { ...NO_DAYS, score: null };
}
export const daysInARow = () => streakOn(readDaily(), today());

/** Only the first go at a day counts. Returns whether this was it. */
function finishDaily(game) {
  const before = readDaily();
  const after = finishDay(before, game.day, today());
  if (after === before) return false;
  store.set('daily', { ...after, score: game.players[0].total });
  app.stats.dailies++;
  return true;
}

/* ---------- What happened ---------- */
/** Records everything once, and says the most interesting thing about it. */
function finish(game) {
  const { settings: s } = game;
  const top = ranking(game)[0].total;
  const notes = [];
  if (game.beat !== null) notes.push(top > game.beat ? T.beaten(game.beat) : top === game.beat ? T.tied(game.beat) : T.notBeaten(game.beat));
  if (game.kind === 'daily') notes.push(finishDaily(game) ? T.dailyCounted(daysInARow()) : T.dailyAgain(readDaily().score));
  if (game.kind === 'normal') {
    const entries = game.players.filter((p) => p.total > 0).map((p) => ({
      name: playerName(p), score: p.total, date: today(), players: game.players.length,
      marks: { assist: s.game === 'draw' ? s.assist : 'none', clue: s.game === 'draw' ? s.clue : 'name', timer: s.timer },
    }));
    const ranks = entries.length ? addScores(s, entries) : [];
    const placed = entries.map((e, i) => ({ ...e, rank: ranks[i] })).filter((e) => e.rank);
    const first = placed.find((e) => e.rank === 1);
    const best = loadScores(s)[0];
    if (first) notes.push(T.firstPlace(first.name, comboLabel(s)));
    else if (placed.length) notes.push(T.placed(placed.map((e) => `${e.name} ${e.rank}`).join(', ')));
    else if (best) notes.push(T.bestSoFar(comboLabel(s), best.score, best.name));
  }
  app.stats.games++;
  store.set('stats', app.stats);
  achieve({ type: 'game', game });
  playSound('results');
  return notes.join(' ');
}

const drawingsOf = (i) => app.game.players.filter((p) => p.drawings[i]).map((p) => [p.drawings[i], colourOf(p)]);

function drawGallery() {
  const several = app.game.players.length > 1;
  $('gallery').replaceChildren(...app.game.countries.map((c, i) => {
    const tile = el('div', 'g-tile');
    const canvas = el('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const scores = el('span', 'g-scores');
    scores.append(...app.game.players.map((p) => el('span', several ? `player-text p${p.colour + 1}` : '', String(roundPoints(p, i)))));
    tile.append(canvas, el('span', 'g-name', countryName(c)), scores);
    drawThumb(canvas, THUMB, prepareCountry(c).norm, drawingsOf(i), app.pal, { noFill: several });
    return tile;
  }));
}

enter.results = () => {
  const { game } = app;
  const rounds = game.countries.length;
  const several = game.players.length > 1;
  if (!game.finished) { game.finished = true; game.note = finish(game); }
  $('results-title').textContent = game.kind === 'daily' ? T.daily : T.results;
  $('results-meta').textContent = [game.kind === 'normal' && comboLabel(game.settings), T.outOf(maxTotal(game))].filter(Boolean).join(' · ');
  const ranked = ranking(game);
  $('results-list').replaceChildren(...ranked.map((p) => {
    const li = el('li', several && p.total === ranked[0].total ? 'winner' : '');
    const left = el('div', 'grow');
    const name = el('span', 'r-name');
    if (several) name.append(el('span', `dot p${p.colour + 1}`));
    name.append(several || p.name ? playerName(p) : T.yourScore);
    left.append(name, el('span', 'r-sub', T.average(Math.round(p.total / rounds))));
    li.append(left, el('strong', 'r-total', String(p.total)));
    return li;
  }));
  $('results-note').textContent = game.note;
  drawGallery();
  $('btn-again').focus({ preventScroll: true });
};
redraw.results = drawGallery;

on('btn-again', () => {
  const { game } = app;
  if (game.kind === 'daily') begin(createDaily(app.data, game.day, game.players[0].name));
  // Another go at a friend's game would be easy, so it's a fresh one like it.
  else begin(createGame(app.data, { ...game.settings, names: game.players.map((p) => p.name) }, Math.random));
});
on('btn-menu', leaveGame);

/* ---------- Challenge a friend ---------- */
function challenge(game) {
  const { total } = ranking(game)[0];
  const most = maxTotal(game);
  const n = game.countries.length;
  const url = new URL('./', location.href);
  if (game.kind === 'daily') url.searchParams.set('day', game.day);
  else url.searchParams.set('play', challengeCode(game));
  url.searchParams.set('beat', total);
  const text = game.kind === 'daily' && game.day === today() ? T.shareDaily(total, most) : (game.settings.game === 'draw' ? T.shareText : T.shareGuess)(total, most, n);
  return { title: T.title, text, url: url.href };
}
export function showMessage(title, text) {
  $('message-title').textContent = title;
  $('message-text').textContent = text;
  openDialog('message');
}
on('btn-share', async () => {
  const message = challenge(app.game);
  const outcome = await share(message);
  if (outcome === 'failed') showMessage(T.copyThis, `${message.text} ${message.url}`);
  if (outcome !== 'copied') return;
  $('btn-share').textContent = T.copied;
  setTimeout(() => { $('btn-share').textContent = T.share; }, 2000);
});

/* ---------- A picture to keep. Not part of the challenge: it shows the answers ---------- */
function picture() {
  const { game, pal } = app;
  const W = 1080, cols = 4, gap = 24, pad = 48;
  const tile = Math.floor((W - pad * 2 - gap * (cols - 1)) / cols);
  const top = 220 + game.players.length * 54;
  const H = top + Math.ceil(game.countries.length / cols) * (tile + 80) + 90;
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: W, height: H });
  const c = canvas.getContext('2d');
  const write = (text, x, y, font, colour, align = 'left') => {
    c.font = font;
    c.fillStyle = colour;
    c.textAlign = align;
    c.fillText(text, x, y);
    return c.measureText(text).width;
  };
  const display = (size) => `700 ${size}px Fraunces, Georgia, serif`;
  const plain = (weight, size) => `${weight} ${size}px system-ui, sans-serif`;
  c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  c.fillRect(0, 0, W, H);
  c.textBaseline = 'top';
  const half = write('Drawn', pad, pad, display(76), pal.ink);
  write('tier', pad + half, pad, display(76), pal.accent);
  write(game.kind === 'daily' ? `${T.daily} · ${game.day}` : game.kind === 'normal' ? comboLabel(game.settings) : T.rounds(game.countries.length), pad, pad + 100, plain(500, 30), pal.soft);
  ranking(game).forEach((p, i) => {
    write(playerName(p), pad, 200 + i * 54, plain(700, 40), colourOf(p));
    write(`${p.total} / ${maxTotal(game)}`, W - pad, 200 + i * 54, plain(700, 40), colourOf(p), 'right');
  });
  game.countries.forEach((country, i) => {
    const x = pad + (i % cols) * (tile + gap);
    const y = top + Math.floor(i / cols) * (tile + 80);
    const small = document.createElement('canvas');
    drawThumb(small, tile, prepareCountry(country).norm, drawingsOf(i), pal, { noFill: game.players.length > 1 });
    c.drawImage(small, x, y, tile, tile);
    let label = countryName(country);
    c.font = plain(600, 24);
    if (c.measureText(label).width > tile) {
      while (c.measureText(`${label}…`).width > tile) label = label.slice(0, -1);
      label += '…';
    }
    write(label, x, y + tile + 10, plain(600, 24), pal.ink);
    let sx = x;
    game.players.forEach((p) => { sx += write(String(roundPoints(p, i)), sx, y + tile + 42, plain(700, 24), colourOf(p)) + 16; });
  });
  write(`${location.host}${new URL('./', location.href).pathname}`.replace(/\/$/, ''), pad, H - 60, plain(500, 26), pal.soft);
  return canvas;
}
on('btn-picture', () => picture().toBlob(async (blob) => {
  if (!blob) return;
  const name = 'drawntier.png';
  const files = [new File([blob], name, { type: 'image/png' })];
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  toast(T.pictureSaved, T.pictureFor(name));
}, 'image/png'));
