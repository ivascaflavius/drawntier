![Drawntier](art/cover.png)

# Drawntier

Draw a country's outline from memory and get scored on how close you came.

### [▶ Play it now](https://ivascaflavius.github.io/border-line/)

Nothing to download and no account. It runs in the browser, on phones, tablets and computers, and you can install it from there to play offline. In English and Romanian.

## Ways to play

- **Draw it:** you're given a country and draw it with a finger, a pen or a mouse. The real outline is laid on top, and you get a score out of 100.
- **From a clue:** a flag or a capital instead of the name. Work out the country first, then draw it.
- **Capital bonus:** after the reveal, pin the capital on the map for up to 20 more points.
- **Guess the shape:** see an outline, pick from four names.
- **Today's five:** the same five countries for everyone, new each day.
- **Challenge a friend:** a link that starts the same game, with your score to beat.
- **Together:** up to four players on one screen.

There are three difficulties, four regions, a one-stroke mode, two kinds of help, a timer, an atlas of your best drawings, high scores and 22 achievements.

## Good to know

- **Mainland only.** Each country's largest landmass counts: Great Britain for the United Kingdom, Honshu for Japan. North is up. Size and place don't matter.
- **151 countries:** United Nations members whose shape can be drawn fairly from Natural Earth's 1:110m map. Countries that are mostly islands, or too small, are left out.
- **No political statement.** Borders and English names are exactly as Natural Earth publishes them, and leaving out a place says nothing about its status. Flags and capitals that are disputed, shared or too alike aren't asked.
- **Privacy:** everything stays in your browser. A challenge link holds the game and your score, nothing about you.
- Drawing needs sight and a pointer. Menus, guessing and pinning the capital work with a keyboard.

## Run it yourself

There's no build step. Serve the folder with any web server:

```bash
python3 -m http.server 4173
```

Then open <http://localhost:4173>. Local copies skip the offline worker, so you always see your latest edit. Add `?sw` to the address to try it.

The tests need Node 22 or newer:

```bash
npm test
```

How it all works is in [SPEC.md](SPEC.md).

## Publishing

Every push to `main` runs the tests and then publishes to GitHub Pages. This needs **Settings > Pages > Source** set to **GitHub Actions** once.

## Credits

An idea by [Flavius Ivașca](https://github.com/ivascaflavius), expanded and built using AI.

- [Natural Earth](https://www.naturalearthdata.com/): country shapes and capitals, public domain
- [world-atlas](https://github.com/topojson/world-atlas) and [topojson-client](https://github.com/topojson/topojson-client) by Mike Bostock, ISC license
- [flag-icons](https://github.com/lipis/flag-icons) by Panayiotis Lipiridis, MIT license
- [Fraunces](https://github.com/undercasetype/Fraunces) by Undercase Type, SIL Open Font License

## License

[MIT](LICENSE). Use it, change it and share it.
