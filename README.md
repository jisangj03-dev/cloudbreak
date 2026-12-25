# Cloudbreak

A booth game about reading the map in a single glance. A run takes a minute and a half at most.

You float above the clouds. They part for about a second, and you see everyone on the field. They close. Click where the enemies were.

Eight rounds, one enemy to start and five at the end, with less time to look each round. Then a score, your initials, and the next person in line.

## Run it

You need Node 18 or newer and a browser. There is nothing to install and nothing to build.

```
node serve.mjs
```

- Game: http://localhost:4173/
- Leaderboard for a second screen: http://localhost:4173/board.html (or press `B` in the game)

After the first visit to the game, both pages also open with the server stopped and the network off.

Tests: `node --test`

## At a booth

| Key | What it does |
| --- | --- |
| `R` | Back to the start screen. While you type initials, letter keys go into the initials instead |
| `F` | Full screen |
| `M` | Sound on or off |
| `B` | Open the leaderboard window |
| `Shift` `C` | On the score screen of a normal run, after the score is saved: make that run the one to beat. On the start screen: remove it |
| `Shift` `E` | Save scores as CSV (latest 5,000 games) |
| `Shift` `X` | Clear all scores (asks first) |
| `?` | Show these keys (not while entering initials) |

- **Nobody has to reset it.** If nobody clicks, types or moves the mouse for 25 seconds during a run, the game returns to the start screen, where it plays by itself until someone steps up. The score screen does the same after 25 seconds without a click or a key. That reset does not save a score if nobody touched the initials. A signed score screen closes after about nine seconds.
- **Scores stay on the machine.** They live in the browser's local storage. The leaderboard window reads the same storage, so it updates without Wi-Fi.
- **Challenge a pro.** Let a player or a staff member do a run, save the score, and then press `Shift` `C`. Everyone after that can play the same eight rounds against them and see their pins next to their own. The leaderboard counts how many runs beat them. Play again after a duel starts a new game with new rounds.
- **Mouse, touch or keyboard.** Arrow keys and Enter play the whole game. On the start screen, Enter starts a normal run and Tab moves to the other buttons. Landscape and portrait screens both fit.
- **Dress it for the event.** Fill in the event name, one line of text, a logo and a QR image in `src/event.js`. They show on the start screen and on the leaderboard. Empty lines show nothing. Put the images in this folder, then reload the page once before you unplug the network.

For a long unattended test, open `http://localhost:4173/?bot=1&speed=4`. The game plays itself and keeps counters in `cloudbreak.soak`.

## Scoring

A pin within 3% of the field width of an enemy is worth 100 points. That falls in a straight line to zero at 25%. If every enemy in a round has a pin and every pin is within 8%, the round is a clean read and pays 25 extra points per enemy. A perfect run is 3,000.

Pins are matched to enemies in whichever way gives the most points, so the order you click in never matters.

The score screen also shows how many of the 24 enemies you remembered and one line about your run, such as which round cost you most. An enemy counts as remembered when your pin is within 8% of the field width. In the average miss, a pin you never placed or one more than 25% away counts as 25%. After a normal run you also see your place today and how far you are from first. If two scores are equal, the faster player ranks higher. Duel scores stay off the daily board, because the eight rounds are the same every time.

## Where the positions come from

Without extra data the game makes up layouts and says so on the start screen: "Sample layouts, not real rounds".

Each made-up round is one of six named attacks: a lone scout, a stack from one side, a crossfire, a pincer, a lurker who came round the back, or a surround. The answer screen names it. The same attack never comes twice in a row.

If `data/layouts.json` exists, the game uses it wherever a layout has the right number of enemies and fills the rest with samples. See [data/README.md](data/README.md) for the format and for why that file is not in this repository.

The GRID match data licence covers the hackathon only. Using positions from it at a booth after the event would need written permission. The sample layouts have no such limit.

## Why test memory and not aim

Benoit and colleagues tested 14 professional esports players and 16 amateur video game players on a set of visual and cognitive tasks. The largest gap between the groups was in visual spatial memory, measured with a test called Spatial Span ([PeerJ, 2020](https://doi.org/10.7717/peerj.10211)).

That is a small study, and it doesn't show that practising such a test makes anyone better at a game. It is a reason to build a booth game around remembering positions instead of clicking fast.

## How it is built

Plain JavaScript modules. No framework, no dependencies, no build step.

| File | Job |
| --- | --- |
| `src/rules.js` | The game as plain functions: rounds, matching pins to enemies, scoring, the blind-side readout |
| `src/sky.js` | Clouds and terrain, drawn by a WebGL shader |
| `clouds.webp` | The cloud layer: sunlight, skylight and height in one image |
| `scripts/bake-clouds.html` | Ray-marches that image. Open it in a browser to bake a new one |
| `src/main.js` | The clock, input and screens |
| `src/event.js` | Event name, logo and QR image for your booth |
| `src/audio.js` | All sound, synthesized in the browser |
| `src/store.js` | Scores, the champion run, CSV |
| `src/board.js`, `board.html` | The second-screen leaderboard |
| `sw.js` | Keeps everything available offline |

`rules.js` has no clock, no DOM and no randomness of its own. A run can be rebuilt from its seed. A challenge replays the saved rounds of the run to beat, so both players get the same eight rounds.

## How it was made

One person directed the project. Claude Code (Anthropic) wrote and tested most of the code. IntelliJ IDEA 2026.3.2 inspected the whole project, and its findings led to six edits in five files. The project also carries three inspection rules of its own, in `.idea/inspectionProfiles/`, for mistakes that only matter in this game. [AI_SHOWCASE.md](AI_SHOWCASE.md) lists what each tool did, what it got wrong and what we did not use.

## License and notices

Code: [MIT](LICENSE). Fonts: SIL Open Font License, see `fonts/`.

Cloudbreak isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Cloudbreak is an independent hackathon entry. It is not made, sponsored or endorsed by Cloud9, JetBrains or GRID.
