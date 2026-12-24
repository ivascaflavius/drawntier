// clues.js
// What stands in for the country's name, and the bonus for finding its capital.
// Pure: chance comes in from outside.

import { clamp01, contains, distPointSegment, bbox } from './geometry.js';
import { prepareCountry } from './scoring.js';

export const CLUES = ['name', 'flag', 'capital', 'mixed'];

export const PEEK_COST = 20;       // points for being told the name after all
export const PIN_POINTS = 20;      // for a pin on the capital
const PIN_FULL = 0.03;             // this close earns them all, as a share of the country's diagonal...
const PIN_ZERO = 0.3;              // ...and this far off earns none
const COAST_TOLERANCE = 0.1;       // degrees: at this map scale some ports are just off the coast
const KM_PER_DEGREE = 111.2;

// Afghanistan's flag is disputed, so it isn't asked. Chad's can't be told from Romania's.
const NO_FLAG_CLUE = new Set(['af', 'td']);
// "Guatemala City" gives the country away.
const NO_CAPITAL_CLUE = new Set(['dj', 'gt', 'mx', 'pa']);

/** Where the capital is, in the same units as country.shape. */
function capitalOnShape({ at, center }) {
  const k = Math.cos(center[1] * Math.PI / 180);
  return [(at[0] - center[0]) * k, center[1] - at[1]];
}

/** Can the capital be pinned? It has to be on the mainland, unlike Copenhagen. */
export function canPin(country) {
  if (!country.at) return false;
  if (country.pinnable === undefined) {
    const [x, y] = capitalOnShape(country);
    const S = country.shape;
    country.pinnable = contains(S, [x, y]) || S.some(([ax, ay], i) => {
      const [bx, by] = S[(i + 1) % S.length];
      return distPointSegment(x, y, ax, ay, bx, by) < COAST_TOLERANCE;
    });
  }
  return country.pinnable;
}

export function canClue(country, clue) {
  if (clue === 'flag') return !NO_FLAG_CLUE.has(country.iso);
  if (clue === 'capital') return !!country.capital && !NO_CAPITAL_CLUE.has(country.iso);
  return true;
}

/** Only the countries these settings can ask about. */
export const askable = (pool, { game, clue, pin }) => (game === 'guess' ? pool : pool.filter((c) => canClue(c, clue) && (!pin || canPin(c))));

/** One clue for each country. */
export const dealClues = (countries, clue, random) => countries.map((country) => {
  if (clue !== 'mixed') return clue;
  const possible = ['name', 'flag', 'capital'].filter((c) => canClue(country, c));
  return possible[Math.floor(random() * possible.length)];
});

export const maxPerRound = (s) => 100 + (s.game === 'draw' && s.pin ? PIN_POINTS : 0);

/** The capital in the units of country.norm, which is what's drawn and tapped on. */
export function capitalPoint(country) {
  const { cx, cy, k } = prepareCountry(country).frame;
  const [x, y] = capitalOnShape(country);
  return [(x - cx) * k, (y - cy) * k];
}

export function scorePin(country, point) {
  const [x, y] = capitalPoint(country);
  const off = Math.hypot(point[0] - x, point[1] - y);
  const b = bbox(country.norm);
  const share = off / Math.hypot(b.w, b.h);
  return {
    points: Math.round(PIN_POINTS * clamp01((PIN_ZERO - share) / (PIN_ZERO - PIN_FULL))),
    km: Math.round((off / country.frame.k) * KM_PER_DEGREE),
  };
}
