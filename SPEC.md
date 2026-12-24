# Drawntier

How the game works. Change this together with the code.

## The game

A turn is `handoff` (whose turn, what to draw), then `playing` or `guessing`. After everyone's turn comes `reveal`, then `pin` if the capital bonus is on. After the last round comes `results`. `js/game.js` holds all of this as plain data, without screen or clock.

| Setting | Values |
|---|---|
| Game | Draw it, Guess the shape |
| Region | World, Europe, Africa, Americas, Asia & Oceania |
| Difficulty | Easy (55 countries), Medium (118), Hard (151) |
| You're given | Name, Flag, Capital, Mixed (one for each round) |
| Capital bonus | Off, On |
| Drawing style | Classic, One stroke (lifting hands it in) |
| Help | None, Memorise first (3 seconds), Neighbours |
| Timer | Off, 30 s, 15 s |
| Rounds, players | 5, 10 or 20; 1 to 4 |

If clues or the capital bonus rule out some countries, the pool shrinks to those that work, so every round is worth the same.

## Scoring

Every drawing is treated alike: the strokes are joined and closed, resampled to 256 even points and lightly smoothed. Pressure is ignored. Then both shapes are moved to their centre and scaled to the same area.

- **Overlap:** shared area over total area, from 0 at 50% to full at 95%.
- **Outline:** the average distance between the outlines, as a share of the country's diagonal, from 0 at 6.5% to full at 0.5%.
- They're mixed 55 to 45. For thin countries overlap counts for less, because a small slip sideways ruins it.
- **Tell me** names the country behind a flag or capital and costs 20 points. The atlas and achievements still use the drawing's own score.
- **Capital bonus:** 20 points within 3% of the country's diagonal, falling to 0 at 30%.
- **Guessing:** 100 within 5 seconds, then 2 less each second, never below 50. Wrong is 0.

The numbers are at the top of `js/scoring.js` and `js/clues.js`.

## Countries, flags and capitals

- Only UN member states, with a mainland of at least 9 points and 0.4 square degrees, and at least 65% of the country's land.
- `js/places.js` has codes, Romanian names and capitals. Countries with a disputed, shared or split capital have none there: Bolivia, Eswatini, Israel, South Africa, Sri Lanka.
- Not asked by flag: Afghanistan (disputed) and Chad (looks like Romania's). Not asked by capital: Djibouti, Guatemala, Mexico, Panama, whose capitals name them.
- A capital can be pinned only if it's on the mainland, or within 0.1° of its coast. Copenhagen isn't.
- `data/flags.json` holds the flags from flag-icons 7.5.0, shrunk with SVGO, by country code.

## Today's five, and links

- Today's five comes from the date on the device: name, flag, name, capital, name, with the capital bonus. Rounds 1, 3 and 5 are Easy countries, 2 and 4 are the rest of Medium. Only the first go at a day counts. Changing the rules or lists changes the day's game: use a new word in the seed.
- `?play=CODE&beat=SCORE` starts the same game, `?day=DATE&beat=SCORE` a daily one. An earlier day never counts as today's. The code is checked piece by piece, and nonsense opens the menu.
- Challenges and daily games don't enter the high scores.

## Saved in the browser

Every key starts with `borderline:`, the game's first name, so nobody lost their atlas in the change.

| Key | Holds |
|---|---|
| `prefs`, `theme` | Language, sound, theme. `theme` is apart because `js/theme-init.js` reads it first |
| `settings` | The last game's settings and names. A name nobody chose is `''` |
| `game` | The game in progress, saved after every step |
| `atlas`, `achievements`, `stats`, `daily`, `introSeen` | Progress |
| `scores:GAME:DIFFICULTY:ROUNDS[:REGION][:pin]` | The best ten for each combination |

## Behaviour

- Back and Escape take one step: close the dialog, pause the game, return to the menu. Only on the menu does Back leave.
- The game pauses when the page is hidden. While paused, the map is hidden too, or it would be extra time to look.
- Music plays from the first turn to the results, and stops for a pause or the menu.
- The screen stays on during a game, for 5 minutes without a touch.
- Achievements wait until the turn is over before they show.
- The saved picture isn't part of a challenge, since it shows the answers.
- The Update button shows on the menu only.

## Files

| | |
|---|---|
| `js/main.js`, `js/app.js` | Opening the app; the current screen and dialog |
| `js/screens/` | One file for each part of the game |
| `js/game.js`, `clues.js`, `scoring.js`, `countries.js`, `records.js`, `achievements.js` | The rules, tested without a browser |
| `js/text/` | All wording, in English and Romanian |
| `sw.js` | Offline copy. One build is used as a whole |
| `art/cover.html` | The cover. Serve the folder, open it at 1280 × 640 and photograph it as `cover.png` |
