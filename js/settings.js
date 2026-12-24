// settings.js
// Two kinds: how the app behaves (language, theme, sound), and how the next
// game is played. Read back as if a stranger wrote them.

import { REGIONS } from './countries.js';
import { CLUES } from './clues.js';
import { store, isRecord } from './store.js';

const oneOf = (list, v, fallback) => (list.includes(v) ? v : fallback);
const level = (v, fallback) => (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback);

export const THEMES = ['auto', 'light', 'dark'];

/* ---------- The app ---------- */
export function readPrefs(saved, theme, oldSound) {
  const p = isRecord(saved) ? saved : {};
  return {
    language: typeof p.language === 'string' ? p.language : null,
    theme: oneOf(THEMES, theme, 'auto'),
    sound: level(p.sound, 80),
    music: level(p.music, 40),
    muted: typeof p.muted === 'boolean' ? p.muted : oldSound === false,
  };
}
let prefs = readPrefs(store.get('prefs', null), store.get('theme', 'auto'), store.get('sound', true));
export const getPrefs = () => prefs;
export function savePrefs(change) {
  prefs = { ...prefs, ...change };
  const { theme, ...rest } = prefs;
  store.set('theme', theme); // on its own, because theme-init.js reads it before anything else
  store.set('prefs', rest);
}

/* ---------- The next game ---------- */
export const GAMES = ['draw', 'guess'];
export const INPUTS = ['classic', 'onestroke'];
export const ASSISTS = ['none', 'memorise', 'neighbours'];
export const DIFFICULTIES = ['easy', 'medium', 'hard'];
export const TIMERS = [0, 30, 15]; // seconds per turn, 0 for none
export const ROUNDS = [5, 10, 20];
export const MAX_PLAYERS = 4;
export const NAME_MAX = 16;

/** Names nobody chose are saved as '', so they follow the language. */
export const cleanName = (v) => {
  const name = typeof v === 'string' ? v.trim().slice(0, NAME_MAX) : '';
  return /^Player [1-4]$/.test(name) ? '' : name;
};

export function readSettings(saved) {
  const s = isRecord(saved) ? saved : {};
  const names = Array.isArray(s.names) ? s.names : [];
  return {
    game: oneOf(GAMES, s.game, 'draw'),
    input: oneOf(INPUTS, s.input ?? s.mode, 'classic'), // the first version called it `mode`
    assist: oneOf(ASSISTS, s.assist, 'none'),
    clue: oneOf(CLUES, s.clue, 'name'),
    pin: s.pin === true,
    timer: oneOf(TIMERS, s.timer, 0),
    region: oneOf(REGIONS, s.region, 'world'),
    difficulty: oneOf(DIFFICULTIES, s.difficulty, 'easy'),
    rounds: oneOf(ROUNDS, s.rounds, 5),
    players: Number.isInteger(s.players) && s.players >= 1 && s.players <= MAX_PLAYERS ? s.players : 1,
    names: Array.from({ length: MAX_PLAYERS }, (_, i) => cleanName(names[i])),
  };
}
