# JetBrains tools: what each one did

Only what really happened is listed here.

## WebStorm 2026.3.2: used

Used on 24 December 2026, on the whole project: mostly from the command line, and at the end in the IDE window. The settings are in `.idea/` and `.editorconfig`.

### Code inspections (`webstorm64.exe inspect`)

The first run on the finished page reported 101 findings, and 75 after the fixes below. The page then grew (scouting sheets, distances, a new Operator view), and the last run reports 99. We went through all of them.

| Finding | What we did |
|---|---|
| `process` and `Buffer` used without an import, in 14 files | Added the imports |
| An exception thrown and caught in the same function in `web/app.js` | Rewrote the loading step |
| A CSS variable that could not be resolved | Added a fallback value. WebStorm still lists it, because JavaScript sets it |
| Mixed British and American spelling in two source files | Changed to American spelling |
| 62 "unused" CSS selectors | Left as they are. The page creates those elements with JavaScript, which the inspection cannot see |
| Fields of the match data and some Node.js types it does not know | Left as they are, they are correct |
| Four links in the README it cannot resolve | Left as they are, the files exist |
| Three writing hints, one of them in a protocol | Left as they are. Protocols are not edited after the test |

### Inspections in the IDE window

We also ran **Code > Inspect Code** on the whole project and opened findings from the Problems panel. That is the WebStorm scene in the video. This list is much longer, about 1,870 items, because it also shows weak warnings and spelling:

- about 1,030 "unresolved reference" warnings. The ones we opened are for `Map`, `JSON` and `Math`, which are part of JavaScript, so they are false. This installation did not load its JavaScript definitions, even after a restart. We did not find out why;
- about 700 spelling hints, most of them in private notes in Portuguese that are not in this repository;
- the rest is mostly the unused CSS selectors and exported functions.

We changed nothing because of this second list.

### Formatting (`webstorm64.exe format`)

Reformatted 20 source files with one shared code style, and the files changed in each later round of work. Each time every test passed afterwards, and rebuilding gave page data identical byte for byte.

The formatter first skipped every file without an error, because the project had no code style saved. We noticed that nothing had changed in Git, added `.idea/codeStyles/`, and ran it again.

### Run configurations

`.idea/runConfigurations/` holds buttons for the page, the tests, the habit report and the data check. They were written by hand. **Run Tell** and **Tests** were run with the IDE's Run button: the report finished without errors and all 54 tests passed. The other two were only run as terminal commands.

## JetBrains Air: not used

Air has a command line tool, but it needs a JetBrains account with an active AI subscription. We did not sign in, so Air did nothing in this project.

## Junie: not used

## Not a JetBrains tool

The code, tests and documents were written by Claude Code (Anthropic), outside the IDE, with a person setting the goals and rules. Claude also operated WebStorm, on the command line and in its window.
