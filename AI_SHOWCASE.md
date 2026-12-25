# How we built Cloudbreak with an AI agent and IntelliJ IDEA

Claude Code wrote most of this game. That left us with a question: who checks code that nobody typed? Our answer was a loop with two different kinds of reviewer.

1. Claude Code writes or changes the code.
2. `node --test` checks the scoring rules.
3. IntelliJ IDEA inspects the whole project. It shares nothing with the agent, so it has no reason to agree with it.
4. Claude Code goes through the findings by type: fix it, or write down why not.
5. We run the same inspection again and compare.

## What IntelliJ IDEA found

We used IntelliJ IDEA 2026.3.2, both from the command line (`idea64 inspect`) and in the editor window. This is the editor on 24 December 2026, showing a repeated lookup in the code that draws the on-screen counter. The menus are in Korean because that is the language of the computer we work on.

![IntelliJ IDEA inspection results beside src/main.js](docs/inspection-2026-12-24.jpg)

| Finding | First run | After fixes | What we did |
|---|---|---|---|
| Comma expression, `src/audio.js` | 1 | 0 | Split it into separate statements |
| Exception thrown and caught in the same function, `serve.mjs` | 1 | 0 | Return the 404 directly for a blocked path |
| Type mismatch, `src/sky.js` | 1 | 0 | Pass the URL as a string |
| Grammar, `README.md` | 2 | 0 | Rewrote both sentences |
| Repeated lookup, `src/main.js` | 6 | 4 | Kept the counter element in one variable |

Both runs were command-line inspections on 24 December 2026, at 01:21 and 12:39 Korea time. All ten rule tests we had then passed after the changes. There are fourteen now.

## Rules we wrote ourselves

The default inspections know JavaScript. They do not know this game. So on 25 December we added three custom inspections of our own to the project profile, [`.idea/inspectionProfiles/Project_Default.xml`](.idea/inspectionProfiles/Project_Default.xml). We ran them from the command line together with the built-in ones.

| Our rule | Why the game needs it | What it found |
|---|---|---|
| A function named `paint…` reads `run.index` in its first 160 characters or so | We once drew the next round's enemies while the clouds were still closing. Drawing code has to ask `roundInView()`. | One more place, in the function that draws the result of a round |
| An `http://` or `https://` address in a JavaScript file, except `localhost` and `www.w3.org` | The game has to work with no Wi-Fi, so no script may load from another address. | Nothing |
| Raw HTML from a script | Visitors type names into this screen. | One place, the arrows in `src/initials.js` |

Neither find was a bug a player could see. Both could have become one after a later change, so we fixed them.

We tested the rules before trusting them. In a copy of the project we added a file that breaks the second and third rules on purpose, and both reported it. The first rule needed no planted mistake, because it found a real place in our own code. Our own rule also got something wrong: it flagged the SVG namespace address in our fix, which is a name and loads nothing. We narrowed the rule. The last full inspection, on 25 December, has no findings from our three rules.

## What it got wrong

These are the counts from the last inspection. Most of what remains is false alarms, and it was worth checking them one by one.

- 13 CSS selectors reported as unused. JavaScript adds all of those classes while the game runs.
- 16 unresolved names. 14 are shader uniforms in `src/sky.js`, looked up by name. The others are Node's own `process` in `serve.mjs` and a `length` in the test file.
- 4 repeated lookups. The inspection reads our `$` as jQuery. Here it is `getElementById`.
- 3 type warnings. Two are on `toLocaleString('en')`, which is a valid call. The third is on the image blob in `scripts/bake-clouds.html`, whose type the inspection could not work out.
- 3 unused names. The operator keys and a getter are looked up while the game runs.

We left 16 style suggestions alone.

## What we did not use

- **The debugger.** The free edition does not open a Node.js run configuration, so we tested with `node --test` and in the browser.
- **The IDE's MCP server.** Turning it on would also have let the agent run terminal commands through the IDE. We did not need that, so we cancelled.
- **Junie and JetBrains Air.** We did not use either one.

## What we learned

- An agent can pass its own tests and still leave small problems behind.
- A second reviewer helps most when it works differently from the first.
- A bug you have already had makes a good inspection rule. The next person, or the next agent, gets the warning in the editor.
- Reading false alarms takes time. Writing down the reason once means the next person can skip them.
