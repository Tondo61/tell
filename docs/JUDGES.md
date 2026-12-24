# See Tell on your computer

About 10 minutes, most of it waiting. You need about 1 GB of free space.

1. Install [Node.js](https://nodejs.org) 24 or newer. To check, run `node --version`.
2. Get this repository: **Code**, then **Download ZIP**, and unzip it. Or use `git clone`.
3. Open a terminal in the folder and run:

   ```
   npm run judge
   ```

4. Answer `y` twice. The first time gets two small tables, the second about 350 MB of match files. Both come from the official hackathon data repository, and its data license applies.
5. When it says **Tell is running**, open <http://localhost:4173>.

Press Ctrl+C in the terminal to stop. Next time, `npm start` is enough.

**You already have the data.** Set `STL_DATA_DIR` to its folder before step 3, and nothing is downloaded again.

- PowerShell: `$env:STL_DATA_DIR = 'C:\path\to\stl-hackathon-2026-grid-starter'`
- macOS or Linux: `export STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter`

## What to look at first

1. **Cloud9**: one habit to prepare for, with the rounds behind it. **Show it on the map** opens it.
2. **Scout a team**: one page per team, ready to print.
3. **How it was tested**: the rules, and what failed.

## If something goes wrong

| You see | Do this |
|---|---|
| `Map.groupBy is not a function`, or an error about `node:` | Update Node.js to 24 |
| PowerShell says scripts are disabled | Run `npm.cmd run judge` |
| `EADDRINUSE` | Something already uses the port. PowerShell: `$env:PORT = 4180`. macOS or Linux: `export PORT=4180`. Then `npm start` and open that port |
| A download failed | Run `npm run judge` again. It only gets what is missing |
