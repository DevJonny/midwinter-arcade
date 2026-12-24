# Second Post, source (spoilers inside)

- `make` builds `build/second-post.gb`. It needs [RGBDS](https://rgbds.gbdev.io) and Python with numpy and pillow.
- `src/` is the game, in Game Boy assembly. `tools/` draws the pictures, holds the rooms, words and tunes, and turns them into data.
- `tools/design.cpp` is the search that found the stone and churchyard puzzles. `tools/model.py` is the rules in Python; it proves each room can be finished.
- `test/build-emu.sh` wraps [SameBoy](https://github.com/LIJI32/SameBoy) for the tests (it looks in `~/w/SameBoy`, built with `make bootroms`). `test/play.py` plays the whole round with button presses, `fuzz.py N` presses at random against the rules, `tune.py K` checks every note, `save.py` checks saving.
- `web/build.py <binjgb folder>` makes the page. binjgb is by Ben Smith, MIT licence, included in the page.
