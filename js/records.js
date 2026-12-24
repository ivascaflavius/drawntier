// records.js
// High scores and the atlas. The lists are pure, saving happens at the edges.

import { thumbOf } from './scoring.js';
import { store, isRecord } from './store.js';

export const HIGHSCORE_LIMIT = 10;
export const MASTERED_SCORE = 80;

/* ---------- High scores: one list for everything that changes how hard it is ---------- */
export const variantOf = (s) => (s.game === 'guess' ? 'guess' : s.input);
export const hasPin = (s) => s.game === 'draw' && !!s.pin;

export function scoresKey(s) {
  const base = `scores:${variantOf(s)}:${s.difficulty}:${s.rounds}`;
  return base + (s.region && s.region !== 'world' ? `:${s.region}` : '') + (hasPin(s) ? ':pin' : '');
}

const clean = (list) => (Array.isArray(list) ? list : [])
  .filter((e) => isRecord(e) && Number.isFinite(e.score) && typeof e.name === 'string')
  .sort((a, b) => b.score - a.score)
  .slice(0, HIGHSCORE_LIMIT);

/** The list with these results in it, and the place each one took (0 for none). */
export function placeScores(list, entries) {
  const merged = clean([...list, ...entries]);
  return { list: merged, ranks: entries.map((e) => merged.indexOf(e) + 1) };
}

export function loadScores(s) {
  const saved = store.get(scoresKey(s), null);
  if (saved === null && s.game !== 'guess' && s.region === 'world' && !hasPin(s)) {
    // The first version kept a single best.
    const old = store.get(`best:${s.input}:${s.difficulty}:${s.rounds}`, null);
    if (isRecord(old)) return clean([{ name: 'Player', date: '', players: 1, ...old }]);
  }
  return clean(saved);
}

export function addScores(s, entries) {
  const { list, ranks } = placeScores(loadScores(s), entries);
  store.set(scoresKey(s), list);
  return ranks;
}
export const clearScores = (s) => store.set(scoresKey(s), []);

/* ---------- Atlas: the best drawing of each country ---------- */
export function loadAtlas() {
  const saved = store.get('atlas', null);
  return isRecord(saved) ? Object.fromEntries(Object.entries(saved).filter(([, e]) => isRecord(e))) : {};
}

/** Adds a drawing. True if it's the best so far. */
export function recordAtlas(atlas, name, score, P, day) {
  const e = atlas[name] || { best: 0, plays: 0 };
  e.plays = (e.plays || 0) + 1;
  const best = !!P && (score > (e.best || 0) || (score === e.best && !e.thumb));
  if (best) Object.assign(e, { best: score, thumb: thumbOf(P), date: day });
  atlas[name] = e;
  return best;
}
export const saveAtlas = (atlas) => store.set('atlas', atlas);
