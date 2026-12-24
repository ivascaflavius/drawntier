// game.js
// A game from start to finish, as plain data: who plays, which countries, whose
// turn, and what was scored. Nothing here knows about the screen or the clock.

import { poolFor } from './countries.js';
import { askable, canClue, canPin, CLUES, dealClues, maxPerRound } from './clues.js';
import { GUESS_CHOICES } from './scoring.js';
import { randomFrom, isDay } from './daily.js';
import { ASSISTS, GAMES, INPUTS, MAX_PLAYERS, TIMERS, cleanName } from './settings.js';
import { isRecord } from './store.js';

export function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Four names for a shape, the wrong ones from the same region first. */
export function dealChoices(data, country, random) {
  const others = data.all.filter((c) => c !== country);
  const near = shuffle(others.filter((c) => c.region === country.region), random);
  const far = shuffle(others.filter((c) => c.region !== country.region), random);
  const wrong = [...near, ...far].slice(0, GUESS_CHOICES - 1).map((c) => c.name);
  return shuffle([...wrong, country.name], random);
}

const RULES = ['game', 'input', 'assist', 'clue', 'pin', 'timer', 'region', 'difficulty', 'rounds', 'players'];

/**
 * `settings.names` may hold '' for a player nobody named. `extra` can bring
 * countries, clues, kind ('normal', 'practice', 'daily', 'challenge'), day and beat.
 */
export function createGame(data, settings, random, extra = {}) {
  const rules = Object.fromEntries(RULES.map((k) => [k, settings[k]]));
  const pool = askable(poolFor(data, rules.difficulty, rules.region), rules);
  const countries = extra.countries || shuffle(pool, random).slice(0, rules.rounds);
  return {
    kind: extra.kind || 'normal',
    day: extra.day || null,
    beat: extra.beat ?? null,
    settings: rules,
    countries,
    clues: extra.clues || dealClues(countries, rules.game === 'draw' ? rules.clue : 'name', random),
    choices: rules.game === 'guess' ? countries.map((c) => dealChoices(data, c, random)) : null,
    players: settings.names.slice(0, rules.players).map((name, i) => ({ name, colour: i, total: 0, scores: [], drawings: [], pins: [] })),
    round: 0,
    turn: 0,
    stage: 'handoff', // handoff | reveal | pin | results
    results: [],      // this round's, one for each player who has played it
    finished: false,  // saved to the high scores
  };
}

export const roundPoints = (player, round) => (player.scores[round] ?? 0) + (player.pins[round]?.points ?? 0);
export const maxTotal = (game) => game.countries.length * maxPerRound(game.settings);
export const ranking = (game) => [...game.players].sort((a, b) => b.total - a.total);

/** A turn's result. `result.P` is the drawing, if there is one worth keeping. */
export function addTurn(game, result) {
  const player = game.players[game.turn];
  player.total += result.score;
  player.scores.push(result.score);
  player.drawings.push(result.P || null);
  game.results.push({ name: player.name, colour: player.colour, ...result });
  game.turn++;
  game.stage = game.turn < game.players.length ? 'handoff' : 'reveal';
}

/** Who pins first moves on each round, since the last one has had longest to think. */
export const pinOrder = (game) => game.players.map((_, i) => game.players[(i + game.round) % game.players.length]);

export function addPin(player, round, pin) {
  player.pins[round] = pin;
  player.total += pin.points;
}

/** On to the next step after looking at the result. */
export function nextStage(game) {
  if (game.stage === 'reveal' && game.settings.game === 'draw' && game.settings.pin) { game.stage = 'pin'; return; }
  game.round++;
  game.turn = 0;
  game.results = [];
  game.stage = game.round < game.countries.length ? 'handoff' : 'results';
}

/* ---------- Today's game: the same five for everyone ---------- */
const DAILY_CLUES = ['name', 'flag', 'name', 'capital', 'name'];
const DAILY_RULES = { game: 'draw', input: 'classic', assist: 'none', clue: 'mixed', pin: true, timer: 0, region: 'world', difficulty: 'medium', rounds: 5, players: 1 };

export function createDaily(data, day, name = '', extra = {}) {
  const random = randomFrom(`daily ${day}`);
  const easy = new Set(data.pools.easy);
  const deck = shuffle(data.pools.medium.filter(canPin), random);
  const countries = [];
  // Three that most people know, and two that fewer do.
  DAILY_CLUES.forEach((clue, i) => {
    const wantEasy = i % 2 === 0;
    countries.push(deck.find((c) => easy.has(c) === wantEasy && !countries.includes(c) && canClue(c, clue)));
  });
  return createGame(data, { ...DAILY_RULES, names: [name] }, random, { kind: 'daily', day, countries, clues: [...DAILY_CLUES], ...extra });
}

/* ---------- Links ---------- */
const letter = (list, v) => String(list.indexOf(v));

/** The same countries, clues and rules, as a short text for a link. */
export function challengeCode(game) {
  const s = game.settings;
  const rounds = game.countries.map((c, i) => c.iso + letter(CLUES, game.clues[i])).join('');
  return ['1', letter(GAMES, s.game), letter(INPUTS, s.input), letter(ASSISTS, s.assist), letter(TIMERS, s.timer), s.pin ? '1' : '0', rounds].join('-');
}

const readScore = (text, most) => (/^\d{1,4}$/.test(text || '') && Number(text) <= most ? Number(text) : null);

/** Null for anything that doesn't make sense: a link can come from anybody. */
export function readChallenge(data, code, beat, name = '') {
  const m = /^1-([01])-([01])-([0-2])-([0-2])-([01])-((?:[a-z]{2}[0-2]){1,20})$/.exec(String(code));
  if (!m) return null;
  const rounds = m[6].match(/.{3}/g);
  const countries = rounds.map((r) => data.byIso.get(r.slice(0, 2)));
  const clues = rounds.map((r) => CLUES[Number(r[2])]);
  const rules = {
    game: GAMES[m[1]], input: INPUTS[m[2]], assist: ASSISTS[m[3]], timer: TIMERS[m[4]], pin: m[5] === '1',
    clue: new Set(clues).size > 1 ? 'mixed' : clues[0], region: 'world', difficulty: 'medium', rounds: rounds.length, players: 1,
  };
  if (countries.includes(undefined) || new Set(countries).size !== countries.length) return null;
  if (rules.pin && !countries.every(canPin)) return null;
  if (!countries.every((c, i) => canClue(c, clues[i]))) return null;
  if (rules.game === 'guess' && (rules.pin || clues.some((c) => c !== 'name'))) return null;
  // The answers offered come from the link itself, so both players get the same ones.
  return createGame(data, { ...rules, names: [name] }, randomFrom(code), { kind: 'challenge', countries, clues, beat: readScore(beat, countries.length * maxPerRound(rules)) });
}

export function readDailyLink(data, day, beat, today, name = '') {
  if (!isDay(day) || day > today) return null;
  const game = createDaily(data, day, name);
  game.beat = readScore(beat, maxTotal(game));
  if (day !== today) game.kind = 'challenge'; // an earlier day never counts as today's
  return game;
}

/* ---------- A game in progress, saved after every step ---------- */
const round3 = (n) => Math.round(n * 1000) / 1000;
const packShape = (P) => (P ? P.filter((_, i) => i % 2 === 0).map(([x, y]) => [round3(x), round3(y)]) : null);

export const packGame = (game) => ({
  ...game,
  v: 1,
  countries: game.countries.map((c) => c.iso),
  players: game.players.map((p) => ({ ...p, drawings: p.drawings.map(packShape) })),
  results: game.results.map((r) => ({ ...r, P: packShape(r.P) })),
});

/** The game again, or null if it can't be made sense of. */
export function unpackGame(data, saved) {
  try {
    if (!isRecord(saved) || saved.v !== 1 || !['handoff', 'reveal', 'pin'].includes(saved.stage)) return null;
    const { v, ...rest } = saved;
    const countries = rest.countries.map((iso) => data.byIso.get(iso));
    const { settings: s, players, round, turn } = rest;
    const sound = countries.length > 0 && countries.every(Boolean) && rest.clues.length === countries.length
      && rest.clues.every((c) => CLUES.includes(c)) && GAMES.includes(s.game) && INPUTS.includes(s.input) && ASSISTS.includes(s.assist) && TIMERS.includes(s.timer)
      && (s.game === 'draw' || rest.choices.length === countries.length)
      && players.length >= 1 && players.length <= MAX_PLAYERS && s.players === players.length
      && players.every((p, i) => p.colour === i && Number.isFinite(p.total) && p.scores.every(Number.isFinite) && Array.isArray(p.drawings) && Array.isArray(p.pins))
      && Number.isInteger(round) && round >= 0 && round < countries.length
      && Number.isInteger(turn) && turn >= 0 && (rest.stage === 'handoff' ? turn < players.length : turn === players.length)
      && rest.results.length === turn;
    if (!sound) return null;
    players.forEach((p) => { p.name = cleanName(p.name); });
    return { ...rest, countries };
  } catch (err) { return null; } // a part is missing
}
