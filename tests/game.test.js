import test from 'node:test';
import assert from 'node:assert/strict';
import { data, settings } from './helpers.js';
import { canClue, canPin, scorePin } from '../js/clues.js';
import { isDay, randomFrom } from '../js/daily.js';
import {
  addPin, addTurn, challengeCode, createDaily, createGame, dealChoices, maxTotal, nextStage, packGame, pinOrder, ranking, readChallenge, readDailyLink, unpackGame,
} from '../js/game.js';
import { checkAchievements, ACHIEVEMENTS } from '../js/achievements.js';
import { placeScores, scoresKey } from '../js/records.js';
import { readPrefs, readSettings } from '../js/settings.js';

const random = (seed) => randomFrom(seed);
const names = (g) => g.countries.map((c) => c.name);
/** Plays to the end, going through a save and back at every step. */
function playOut(game, rand) {
  let g = game;
  let steps = 0;
  while (g.stage !== 'results') {
    assert.ok(++steps < 1000, 'the game never ends');
    const again = unpackGame(data, JSON.parse(JSON.stringify(packGame(g))));
    assert.ok(again, `can't be carried on from ${g.stage}`);
    assert.deepEqual(names(again), names(g));
    g = again;
    if (g.stage === 'handoff') {
      const score = Math.floor(rand() * 101);
      const guess = g.settings.game === 'guess';
      addTurn(g, guess ? { score, choice: g.choices[g.round][0], correct: score > 0, seconds: 3 } : { score, P: null, error: null, iouPart: 0, boundaryPart: 0 });
    } else if (g.stage === 'pin') {
      for (const p of pinOrder(g)) addPin(p, g.round, { at: [0, 0], ...scorePin(g.countries[g.round], [rand() - 0.5, rand() - 0.5]) });
      nextStage(g);
    } else nextStage(g);
  }
  return g;
}

test('games of every kind can be played to the end, and carried on at any step', () => {
  const rand = random('games');
  const any = (list) => list[Math.floor(rand() * list.length)];
  for (let i = 0; i < 300; i++) {
    const s = settings({
      game: any(['draw', 'draw', 'guess']), clue: any(['name', 'flag', 'capital', 'mixed']), pin: any([true, false]),
      region: any(['world', 'europe', 'americas']), difficulty: any(['easy', 'medium', 'hard']), rounds: any([5, 10, 20]), players: any([1, 2, 4]),
    });
    const g = playOut(createGame(data, s, rand), rand);
    assert.equal(new Set(names(g)).size, g.countries.length, 'no country twice');
    for (const p of g.players) {
      assert.equal(p.scores.length, g.countries.length);
      assert.equal(p.total, p.scores.reduce((a, b) => a + b, 0) + p.pins.reduce((a, b) => a + b.points, 0));
      assert.ok(p.total <= maxTotal(g));
    }
    assert.ok(ranking(g).every((p, j, all) => !j || all[j - 1].total >= p.total));
  }
});

test('a saved game that makes no sense is left out instead of breaking', () => {
  const good = packGame(createGame(data, settings({ players: 2 }), random('x')));
  assert.ok(unpackGame(data, good));
  for (const change of [{ v: 2 }, { stage: 'results' }, { countries: ['zz'] }, { countries: [] }, { players: [] }, { players: null }, { round: 9 }, { turn: 2 }, { clues: ['name'] }, { settings: null }, { results: [1] }]) {
    assert.equal(unpackGame(data, { ...good, ...change }), null, JSON.stringify(change));
  }
  for (const junk of [null, 1, 'x', [], {}]) assert.equal(unpackGame(data, junk), null);
});

test('the first to pin changes from round to round', () => {
  const g = createGame(data, settings({ players: 3, pin: true }), random('p'));
  const firsts = [0, 1, 2, 3].map((round) => pinOrder({ ...g, round })[0].colour);
  assert.deepEqual(firsts, [0, 1, 2, 0]);
});

test('guessing: four different names, the right one among them, and not always in one place', () => {
  const rand = random('choices');
  const places = [0, 0, 0, 0];
  for (const c of data.all) {
    const choices = dealChoices(data, c, rand);
    assert.equal(new Set(choices).size, 4);
    places[choices.indexOf(c.name)]++;
  }
  assert.ok(places.every((n) => n > 15), String(places));
});

test('today’s five: the same for everyone, new every day, and always playable', () => {
  const seen = new Set();
  for (let d = 0; d < 400; d++) {
    const day = new Date(Date.UTC(2026, 11, 24) + d * 864e5).toISOString().slice(0, 10);
    assert.ok(isDay(day));
    const g = createDaily(data, day);
    assert.deepEqual(names(createDaily(data, day)), names(g));
    assert.equal(new Set(names(g)).size, 5);
    assert.deepEqual(g.clues, ['name', 'flag', 'name', 'capital', 'name']);
    g.countries.forEach((c, i) => assert.ok(canPin(c) && canClue(c, g.clues[i]), `${day} ${c.name}`));
    seen.add(names(g).join());
  }
  assert.equal(seen.size, 400);
});

test('a challenge link starts the same game', () => {
  const rand = random('links');
  for (const change of [{}, { clue: 'mixed', pin: true, rounds: 20, difficulty: 'medium', timer: 15 }, { game: 'guess', rounds: 10 }, { input: 'onestroke', assist: 'neighbours', clue: 'flag' }]) {
    const g = createGame(data, settings(change), rand);
    const code = challengeCode(g);
    assert.match(code, /^[a-z0-9-]+$/);
    const [a, b] = [readChallenge(data, code, '250'), readChallenge(data, code, null)];
    assert.deepEqual(names(a), names(g));
    assert.deepEqual(a.clues, g.clues);
    assert.deepEqual(a.choices, b.choices);
    for (const k of ['game', 'input', 'assist', 'timer', 'pin']) assert.equal(a.settings[k], g.settings[k]);
    assert.deepEqual([a.kind, a.beat, b.beat], ['challenge', 250, null]);
  }
});

test('a link that makes no sense is ignored', () => {
  for (const code of ['', 'x', '1-0-0-0-0-0-', '1-0-0-0-0-0-zz0', '1-0-0-0-0-0-fr0fr0', '1-0-0-0-0-0-fr3', '1-0-0-0-0-1-dk0', '1-0-0-0-0-0-af1', '1-0-0-0-0-0-il2', '1-1-0-0-0-0-fr1', '1-9-0-0-0-0-fr0', '2-0-0-0-0-0-fr0', `1-0-0-0-0-0-${'fr0'.repeat(21)}`, '<b>', null]) {
    assert.equal(readChallenge(data, code, '1'), null, String(code));
  }
  assert.equal(readChallenge(data, '1-0-0-0-0-0-fr0', '9999').beat, null);
  assert.equal(readChallenge(data, '1-0-0-0-0-0-fr0', '-5').beat, null);
  assert.equal(readDailyLink(data, '2026-13-40', '1', '2026-12-24'), null);
  assert.equal(readDailyLink(data, '2026-12-25', '1', '2026-12-24'), null, 'tomorrow stays a surprise');
});

test('an earlier day from a link never counts as today’s', () => {
  assert.equal(readDailyLink(data, '2026-12-24', '300', '2026-12-24').kind, 'daily');
  const old = readDailyLink(data, '2026-12-20', '300', '2026-12-24');
  assert.deepEqual([old.kind, old.beat], ['challenge', 300]);
});

test('high scores keep the best ten, apart for whatever changes the points', () => {
  const list = Array.from({ length: 10 }, (_, i) => ({ name: 'A', score: 100 + i }));
  const { list: next, ranks } = placeScores(list, [{ name: 'B', score: 500 }, { name: 'C', score: 1 }]);
  assert.deepEqual([next.length, next[0].name, ranks], [10, 'B', [1, 0]]);
  const s = settings();
  // The names the first versions used, so their scores are still found.
  assert.equal(scoresKey(s), 'scores:classic:easy:5');
  assert.equal(scoresKey({ ...s, region: 'europe' }), 'scores:classic:easy:5:europe');
  assert.equal(scoresKey({ ...s, pin: true }), 'scores:classic:easy:5:pin');
  assert.equal(scoresKey({ ...s, game: 'guess', pin: true }), 'scores:guess:easy:5');
});

test('settings survive anything found in storage, and older versions', () => {
  for (const junk of [null, 1, 'x', [], { rounds: 7, players: 99, names: 5, clue: {} }]) assert.deepEqual(readSettings(junk), settings());
  assert.equal(readSettings({ mode: 'onestroke' }).input, 'onestroke');
  assert.deepEqual(readSettings({ names: ['Player 1', ' Ana ', 3] }).names, ['', 'Ana', '', '']);
  assert.deepEqual(readPrefs(null, 'dark', false), { language: null, theme: 'dark', sound: 80, music: 40, muted: true });
});

const earned = (event, { atlas = {}, dailies = 0 } = {}) => checkAchievements(event, { atlas, data, unlocked: {}, stats: { dailies }, day: '2026-12-24' });
const drawing = (change) => ({ type: 'drawing', score: 75, input: 'classic', assist: 'none', timer: 0, clue: 'name', peeked: false, country: 'France', ...change });
const finished = (change, scores) => {
  const g = createGame(data, settings({ players: scores.length, ...change }), random('a'));
  scores.forEach((list, i) => { g.players[i].scores = list; g.players[i].total = list.reduce((a, b) => a + b, 0); });
  return { type: 'game', game: g };
};
const drawn = (list, best) => Object.fromEntries(list.map((c) => [c.name, { best, plays: 1 }]));

test('each achievement: earned when it should be, and not when it just misses', () => {
  const europe = data.all.filter((c) => c.region === 'europe');
  const cases = {
    first: [[drawing({ score: 0 })], [finished({}, [[0, 0, 0, 0, 0]])]],
    sharp: [[drawing({ score: 90 })], [drawing({ score: 89 })]],
    carto: [[drawing({ score: 95 })], [drawing({ score: 94 })]],
    steady: [[finished({}, [[70, 70, 70, 70, 70]])], [finished({}, [[100, 100, 100, 100, 69]])]],
    onestroke: [[drawing({ score: 80, input: 'onestroke' })], [drawing({ score: 80 })]],
    thin: [[drawing(), { atlas: { Chile: { best: 70 }, Norway: { best: 70 }, Vietnam: { best: 70 } } }], [drawing(), { atlas: { Chile: { best: 99 }, Norway: { best: 99 } } }]],
    boot: [[drawing({ country: 'Italy', score: 85 })], [drawing({ score: 85 })]],
    hardliner: [[finished({ difficulty: 'hard', rounds: 10 }, [Array(10).fill(60)])], [finished({ difficulty: 'medium', rounds: 10 }, [Array(10).fill(99)])]],
    globe50: [[drawing(), { atlas: drawn(data.all.slice(0, 50), 1) }], [drawing(), { atlas: drawn(data.all.slice(0, 49), 1) }]],
    globe100: [[drawing(), { atlas: drawn(data.all.slice(0, 100), 1) }], [drawing(), { atlas: drawn(data.all.slice(0, 99), 1) }]],
    globeall: [[drawing(), { atlas: drawn(data.all, 1) }], [drawing(), { atlas: drawn(data.all.slice(1), 1) }]],
    continent: [[drawing(), { atlas: drawn(europe, 1) }], [drawing(), { atlas: drawn(europe.slice(1), 1) }]],
    master25: [[drawing(), { atlas: drawn(data.all.slice(0, 25), 80) }], [drawing(), { atlas: drawn(data.all.slice(0, 25), 79) }]],
    colours: [[drawing({ clue: 'flag', score: 70 })], [drawing({ clue: 'flag', score: 99, peeked: true })]],
    state: [[drawing({ clue: 'capital', score: 70 })], [drawing({ clue: 'capital', score: 69 })]],
    pinpoint: [[{ type: 'pin', points: 20 }], [{ type: 'pin', points: 19 }]],
    quickeye: [[finished({ game: 'guess' }, [[50, 60, 70, 80, 90]])], [finished({ game: 'guess' }, [[50, 60, 0, 80, 90]])]],
    memory: [[drawing({ score: 80, assist: 'memorise' })], [drawing({ score: 80, assist: 'neighbours' })]],
    clock: [[drawing({ score: 80, timer: 15 })], [drawing({ score: 80, timer: 30 })]],
    regular: [[drawing(), { dailies: 7 }], [drawing(), { dailies: 6 }]],
    comeback: [[finished({}, [[10, 10, 90, 90, 90], [50, 50, 10, 10, 10]])], [finished({}, [[60, 60, 90, 90, 90], [50, 50, 10, 10, 10]])]],
    sweep: [[finished({}, [[9, 9, 9, 9, 9], [1, 1, 1, 1, 1]])], [finished({}, [[9, 9, 9, 9, 1], [1, 1, 1, 1, 1]])]],
  };
  assert.deepEqual(Object.keys(cases).sort(), ACHIEVEMENTS.map((a) => a.id).sort());
  for (const [id, [yes, no]] of Object.entries(cases)) {
    assert.ok(earned(...yes).includes(id), `${id} should be earned`);
    assert.ok(!earned(...no).includes(id), `${id} should not be earned`);
  }
});
