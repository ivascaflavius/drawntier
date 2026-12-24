// turns.js
// Starting a game, carrying one on, and moving it from step to step. After
// every step it's saved, so a reload or a closed tab loses at most one drawing.

import { app, announce, go } from '../app.js';
import { createGame, createDaily, packGame, unpackGame } from '../game.js';
import { checkAchievements } from '../achievements.js';
import { dayOf } from '../daily.js';
import { store } from '../store.js';
import { T, countryName, playerName } from '../text.js';

export const today = () => dayOf(new Date());
const SCREENS = { handoff: 'handoff', reveal: 'reveal', pin: 'pin', results: 'results' };

export function save() {
  // Practising one country leaves a real game in progress alone.
  if (!app.game || app.game.kind === 'practice') return;
  if (app.game.stage === 'results') store.remove('game');
  else store.set('game', packGame(app.game));
}
export const savedGame = () => (app.data ? unpackGame(app.data, store.get('game', null)) : null);

/** Shows the step the game is at. */
export function show() {
  save();
  go(SCREENS[app.game.stage]);
}

export function begin(game) {
  if (!game?.countries.length) return;
  app.game = game;
  show();
}
export const beginNormal = () => begin(createGame(app.data, app.settings, Math.random));
export const beginDaily = () => begin(createDaily(app.data, today(), app.settings.names[0]));
export function beginPractice(country) {
  begin(createGame(app.data, { ...app.settings, game: 'draw', clue: 'name', players: 1, rounds: 1, pin: false }, Math.random, { kind: 'practice', countries: [country] }));
}
export const carryOn = () => begin(savedGame());

export function leaveGame() {
  const practice = app.game?.kind === 'practice';
  app.game = null;
  go(practice ? 'atlas' : 'menu');
}

export const country = () => app.game.countries[app.game.round];
export const clue = () => app.game.clues[app.game.round];
export const player = () => app.game.players[app.game.turn];
export const roundLabel = () => (app.game.kind === 'practice' ? T.practice : T.roundOf(app.game.round + 1, app.game.countries.length));
export const colourOf = (p) => (app.game.players.length > 1 ? app.pal.players[p.colour] : app.pal.accent);

/** The name and colour of a player, or nothing when somebody plays alone. */
export function showPlayer(node, p) {
  const several = app.game.players.length > 1;
  node.textContent = several ? playerName(p) : '';
  node.className = several ? `player p${p.colour + 1}` : 'player';
}

/** Shows the flag of a country in an <img>, if flags have arrived. */
export function showFlag(img, c, alt = T.flagOf(countryName(c))) {
  const src = app.flags?.[c.iso];
  img.hidden = !src;
  if (src) { img.src = src; img.alt = alt; } else { img.removeAttribute('src'); img.alt = ''; }
}

export function achieve(event) {
  const got = checkAchievements(event, { atlas: app.atlas, data: app.data, unlocked: app.unlocked, stats: app.stats, day: today() });
  if (!got.length) return;
  store.set('achievements', app.unlocked);
  announce(got);
}
