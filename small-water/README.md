# Small water

A sealed jar of pond water where soft little creatures really evolve, while you tilt it, warm it, shade it and follow the families you grow fond of.

**[Play it here](https://devjonny.github.io/midwinter-arcade/small-water/)**, or download `small-water.html` and open it in a browser.

![Small water](picture.png)

## Working on it

`small-water.html` is the whole thing in one file. It opens from disk or any web host, loads nothing from elsewhere, and keeps the jar in the browser (IndexedDB, name `small-water`).

- `src/sim.js` the water and creatures (no drawing; also runs in Node), `src/host.js` keeps a jar running in a worker, `src/draw.js` and `src/app.js` the page, `src/shell.html` layout, `src/about.html` and `src/story.html` the words.
- `src/first-jar.json` is the jar it opens with: seed 2, grown for 5.5 hours, made by `tests/grow.js` then `tests/embed.js`.
- Build: `node src/build.js`.
- Tests (Node; the page ones need Playwright): `tests/ui.js`, `tests/phone.js`, `tests/steer.js`, `tests/swim.js`, `tests/survey.js SEED HOURS` with `tests/report.js`, `tests/grow.js SEED HOURS` then `tests/ancestors.js SEED HALFHOURS` for descendants against ancestors.
- Fonts: Bellota and Bellota Text, SIL Open Font License, texts in `src/fonts/`.
