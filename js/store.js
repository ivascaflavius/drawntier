// store.js
// Everything saved in the browser goes through here. All of a user's projects
// share one github.io address, so every key has a prefix. It's the game's first
// name, Borderline, and stays that way so nobody loses their atlas.

const PREFIX = 'borderline:';

export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(PREFIX + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (err) { return fallback; } // blocked, or damaged
  },
  set(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (err) { /* full or blocked: it still works, it just isn't saved */ }
  },
  remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch (err) { /* as above */ }
  },
};

export const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
