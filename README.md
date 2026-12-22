# RoadCraft TTC Studio

Interactive tabletop Temporary Traffic Control (TTC) road diagram generator following FHWA MUTCD 11th Edition, AASHTO Green Book, PROWAG, and Utah DOT (UDOT) standards.

## Quick Start (No Installation Required)

1. Download or clone this repository.
2. Double-click **`RoadCraft-TTC-Studio.html`** to open it directly in Chrome, Edge, Safari, or Firefox.

> **Note:** Do not open `index.html` directly — `index.html` is the Vite development entry file and requires a local dev server. Use **`RoadCraft-TTC-Studio.html`** for double-click offline use.

## Developer Mode (Local Dev Server)

Requires [Node.js](https://nodejs.org/) 20+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite in your browser.

### Other Commands

- `npm run build` — Type-check and build the production web bundle into `dist/`.
- `npm run build:standalone` — Rebuild the single-file offline `RoadCraft-TTC-Studio.html` after making code changes.
- `npx vitest run` — Run the engine unit tests.
