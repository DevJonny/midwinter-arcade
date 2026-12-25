# Midwinter Arcade

Games, toys and tools, all made on Christmas Eve 2026.

**[Step inside](https://devjonny.github.io/midwinter-arcade/)**

## Play in your browser

| | |
|---|---|
| [Skerrylight](skerrylight/) | Keep a lighthouse for one night. One beam, several ships and not enough oil. |
| [Light Fingers](light-fingers/) | One thief, one night, a different museum every time. Nothing moves until you do. |
| [Paternoster](paternoster/) | Write the program that runs the lift in a hotel that is not quite right. |
| [Mothsong](mothsong/) | Plant a night garden so that a moth, flying from flower to flower, plays the tune. |
| [Here Be Liars](here-be-liars/) | Chart an island from travellers who are each wrong in their own consistent way. |
| [Cinderskate](cinderskate/) | You are an ember on a frozen lake. Skate a loop and what's inside it goes under. |
| [The Morning Pot](morning-pot/) | A village newspaper has dropped one letter from every headline. Find them before breakfast. |
| [Second Post](second-post/) | A night postman, a lantern and a village as it was twenty years ago. A real Game Boy game. |
| [Tantamount](tantamount/) | Match the size of a rival group exactly and it turns to your side. |
| [A Word from the Dead](a-word-from-the-dead/) | A séance round one laptop. Somebody at the table is haunted. Work out who. |
| [The long parish](long-parish/) | A thousand years of one small town, and everybody who ever lived in it. |
| [Small water](small-water/) | A sealed jar of pond water where soft little creatures really evolve. |
| [Thrum](thrum/) | A tiny language for a loom. Whatever you type, it weaves. |
| [Overhead](overhead/) | The real sky, right now, worked out as you watch. |
| [Backtrack](backtrack/) | Watch a .NET regular expression run, as a train on a railway. |

## Run in your terminal

| | |
|---|---|
| [Nobody Below](nobody-below/) | Someone is missing from a salt mine full of other people's paper. All you have is their laptop. |
| [Rockpool](rockpool/) | The programs running on your Mac, as creatures in a rock pool. |
| [git dig](git-dig/) | Any git repository, as an archaeological site. |

## Print and play

| | |
|---|---|
| [Underwinter](underwinter/) | Dig a burrow with two dice and a pencil, and get everyone fed before the snow. |

Skerrylight, Light Fingers, Paternoster, Overhead and Backtrack also run in the terminal, from the same source. Tantamount has a [board you can print](tantamount/tantamount-board.pdf).

## Spoilers

Folders with SPOILERS in their name give away a story, answers or solutions. Play first.

## The site

`node site/build.js out` writes everything except the compiled C# programs, which GitHub Actions adds. `terminal/` is the small terminal that Light Fingers, Paternoster, Overhead and Backtrack share in the browser. `site/creations.json` lists what's in the arcade. The site installs as an app: `site/sw.js` keeps the games for when there's no connection, and `node site/offline.js out`, run last, fills in its list of files. Pushes to `main` publish it.

Fonts, data and libraries by other people keep their own licences, listed on the [credits page](https://devjonny.github.io/midwinter-arcade/credits/) and in `site/credits.json`.
