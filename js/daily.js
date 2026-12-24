// daily.js
// The same game for everyone on one day, or for everyone with the same link.
// Pure: today's date comes in from outside.

/** A random generator from a text. The same text always gives the same numbers, from 0 up to 1. */
export function randomFrom(text) {
  let a = 2166136261;
  for (const c of String(text)) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');
/** "2026-12-24", by the clock on the device. */
export const dayOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dayBefore = (day) => new Date(Date.parse(`${day}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);

export function isDay(text) {
  const time = Date.parse(`${text}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

export const NO_DAYS = { last: '', streak: 0 };
/** Days in a row, still alive if today's or yesterday's was finished. */
export const streakOn = (days, today) => (days.last && (days.last === today || days.last === dayBefore(today)) ? days.streak : 0);

/**
 * After finishing a daily game. `day` is the day the game was for, not the day
 * it ended on: one begun just before midnight still counts. Leave out games
 * opened from a link to an earlier day, or they would mend a missed streak.
 */
export function finishDay(days, day, today) {
  if (day === days.last || (day !== today && (day > today || day < days.last))) return days;
  return { last: day, streak: streakOn(days, day) + 1 };
}
