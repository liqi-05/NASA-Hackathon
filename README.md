# Interplanetary Survival Guide — Martian Map

An interactive 3D Mars globe that doubles as a survival guide, built for the
**NASA Space Apps Challenge 2026**. Explore the Martian surface and discover where a
human explorer could find water, land safely, and what hazards to avoid.

## What it does

- **3D Mars globe** (CesiumJS) with real Mars basemap imagery and MOLA-derived elevation.
- **Survival data layers** — essentials (elevation, water/ice, candidate landing/base sites),
  plus hazards (steep slopes, dust storms, extreme cold), resources, and climate.
- **Guided narrative** — curated points of interest you can click through for a demo tour.
- **Click-anywhere survival report** — click any location for elevation, nearest water-ice
  and its distance, a hazard rating, resource hints, and temperature.

Every data source degrades gracefully to bundled sample data, so the app always runs —
even offline.

## Quick start

| Goal | npm script |
| --- | --- |
| Install dependencies | `npm install` |
| Serve locally (http://localhost:5173) | the `dev` script |
| Production build | the `build` script |
| Run tests (Vitest) | the `test` script |
| Type-check only | the `typecheck` script |

Run scripts with `npm run <script>` (e.g. `npm run build`); tests run with `npm test`.

## Configuration

Copy `.env.example` to `.env`. All values are optional — the app runs with bundled sample
data when they're blank. A Cesium ion token (`VITE_CESIUM_ION_TOKEN`) unlocks higher-quality
imagery/terrain but is not required. Never commit your real `.env`.

## Data & attribution

See `docs/data-sources.md` for the NASA/USGS datasets and tools used, and which layers use
live data vs bundled samples in the current build.

## Demo

A ~30-second guided tour script lives in `docs/demo-script.md`.

## Project layout

- `src/config/` — Config_Loader (env to AppConfig)
- `src/data/` — Data_Provider (remote to fallback) + bundled samples + POIs
- `src/geo/` — geodesy helpers (haversine, centroids)
- `src/globe/` — Globe_Renderer (CesiumJS Mars viewer)
- `src/layers/` — Layer_Manager (layer registry + visibility)
- `src/poi/` — POI_System (markers, popups, guided narrative)
- `src/report/` — Survival_Report (click-anywhere report assembly)
- `src/ui/` — UI shell (toggles + side panel)
- `docs/` — NASA Space Apps submission deliverables
