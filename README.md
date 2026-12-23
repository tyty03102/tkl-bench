# TKL Bench

Design a tenkeyless keyboard in 3D, swap every part, and type on it to hear that build. Runs entirely in the browser; `npm run build` makes a static site in `dist/` that works from any folder or web host.

| Command | What it does |
|---|---|
| `npm install` | once, to fetch the tools |
| `npm run dev` | local site with live reload |
| `npm run build` | type-check and build `dist/` |
| `npm test` | keycap shapes, before/after of every part, hidden-recording check, match to ten real keyboards and nine fresh ones, a price on every part, no steady ringing notes, 400 random builds |
| `node tests/clips.ts` | rewrite the listening clips in `listening/` |

`tests/browser.js` measures latency and dropouts in a running page: load it, then call `audioTest()`.

## Adding things

- **Parts:** `src/data/parts.ts`. Each entry holds a material's physical numbers and its look. The interface, 3D board and sound all read from it.
- **Switches:** `src/data/switches.ts`. List any unpublished figure in `est`. A switch with a recording also gets a `set`.
- **Prices:** `src/data/prices.ts`, with the shop and date behind each one. They were read in December 2026 and need refreshing by hand.
- **Layouts:** `src/data/layout.ts` holds the keys. The case openings in `src/scene/geometry.ts` (`OPEN`) follow the key clusters and need matching outlines.
- **Recordings:** `tools/audio/` cuts and levels them, then writes `public/audio/`. Add the source and license to `credits.html`.

## How the sound works

`src/audio/model.ts` turns a build into numbers, `render.ts` turns those into a clip per key, `worker.ts` prepares every key ahead of time, and `player.ts` only starts finished clips, so a key press costs the same on any build.

## Publishing

Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/pages.yml`).

## Licenses

Audio sources and licenses are listed in `credits.html`. The Mechvibes recordings are CC BY 4.0, so that page has to stay reachable from the site.
