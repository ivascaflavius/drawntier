// achievements.js
// What can be earned, and when. The words are in js/text. They never change how
// the game plays.

import { REGION_MEMBERS } from './countries.js';
import { MASTERED_SCORE } from './records.js';
import { PIN_POINTS } from './clues.js';
import { roundPoints } from './game.js';

const list = (group, ...ids) => ids.map((id) => ({ id, group }));
export const ACHIEVEMENTS = [
  ...list('start', 'first'),
  ...list('skill', 'sharp', 'carto', 'steady', 'onestroke', 'thin', 'boot', 'hardliner'),
  ...list('explorer', 'globe50', 'globe100', 'globeall', 'continent', 'master25'),
  ...list('modes', 'colours', 'state', 'pinpoint', 'quickeye', 'memory', 'clock', 'regular'),
  ...list('together', 'comeback', 'sweep'),
];

const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

/** Progress for the collection-type achievements: [current, target]. */
export function achievementProgress(id, atlas, data, stats) {
  const drawn = Object.keys(atlas).filter((n) => data.byName.has(n) && atlas[n].best > 0);
  const best = (n) => (atlas[n] ? atlas[n].best || 0 : 0);
  switch (id) {
    case 'thin': return [['Chile', 'Norway', 'Vietnam'].filter((n) => best(n) >= 70).length, 3];
    case 'globe50': return [drawn.length, 50];
    case 'globe100': return [drawn.length, 100];
    case 'globeall': return [drawn.length, data.all.length];
    case 'master25': return [drawn.filter((n) => best(n) >= MASTERED_SCORE).length, 25];
    case 'continent': {
      let bestFrac = [0, 1];
      for (const r of Object.keys(REGION_MEMBERS)) {
        const names = data.all.filter((c) => c.region === r).map((c) => c.name);
        const done = names.filter((n) => best(n) > 0).length;
        if (done / names.length >= bestFrac[0] / bestFrac[1]) bestFrac = [done, names.length];
      }
      return bestFrac;
    }
    case 'regular': return [stats.dailies, 7];
    default: return null;
  }
}

/** Returns the ids that are newly unlocked by this event. */
export function checkAchievements(event, { atlas, data, unlocked, stats, day }) {
  const got = [];
  const give = (id) => { if (!unlocked[id]) { unlocked[id] = day; got.push(id); } };
  if (event.type === 'drawing') {
    const { score, input, assist, timer, clue, peeked } = event; // score: the drawing's own
    give('first');
    if (score >= 90) give('sharp');
    if (score >= 95) give('carto');
    if (input === 'onestroke' && score >= 80) give('onestroke');
    if (assist === 'memorise' && score >= 80) give('memory');
    if (timer === 15 && score >= 80) give('clock');
    if (clue === 'flag' && !peeked && score >= 70) give('colours');
    if (clue === 'capital' && !peeked && score >= 70) give('state');
    if (event.country === 'Italy' && score >= 85) give('boot');
  }
  if (event.type === 'pin' && event.points === PIN_POINTS) give('pinpoint');
  if (event.type === 'game') {
    const g = event.game;
    const s = g.settings;
    const rounds = g.countries.length;
    if (s.game === 'draw' && rounds >= 5 && g.players.some((p) => p.scores.every((x) => x >= 70))) give('steady');
    if (s.game === 'draw' && s.difficulty === 'hard' && rounds >= 10 &&
      g.players.some((p) => sum(p.scores) / rounds >= 60)) give('hardliner');
    if (s.game === 'guess' && rounds >= 5 && g.players.some((p) => p.scores.every((x) => x > 0))) give('quickeye');
    if (g.players.length > 1) {
      const top = Math.max(...g.players.map((p) => p.total));
      const winners = g.players.filter((p) => p.total === top);
      if (winners.length === 1) {
        const w = winners[0];
        const half = Math.floor(rounds / 2);
        if (half > 0) {
          const at = (p) => sum(p.scores.slice(0, half).map((_, i) => roundPoints(p, i)));
          const lowest = Math.min(...g.players.map(at));
          if (at(w) === lowest && g.players.some((p) => at(p) > lowest)) give('comeback');
        }
        if (rounds >= 5 && w.scores.every((_, i) => g.players.every((p) => p === w || roundPoints(p, i) < roundPoints(w, i)))) give('sweep');
      }
    }
  }
  for (const { id } of ACHIEVEMENTS) {
    const pr = achievementProgress(id, atlas, data, stats);
    if (pr && pr[0] >= pr[1]) give(id);
  }
  return got;
}
