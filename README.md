# Interplanetary Survival Guide — Martian Map

An interactive 3D Mars globe that doubles as a survival guide, built for the
**NASA Space Apps Challenge 2026**. Explore real places on Mars and, for each, see where a
human explorer could find water, land safely, and what hazards to avoid.

## What it does

- **3D Mars globe** (CesiumJS) rendered from **NASA Mars Trek** imagery — the Viking
  colorized global mosaic with MOLA relief — against a starfield backdrop.
- **Clickable space-element markers** at eight real sites: Jezero (Perseverance), Gale
  (Curiosity), Chryse (Viking 1), Arcadia Planitia (base candidate), Planum Boreum,
  Olympus Mons, Valles Marineris, and Hellas Planitia.
- **Fly-in + info card** — click a marker (or pick it from the sites list) and the camera
  flies in, opening a card with mission/landmark quick-facts and a **survival report**:
  nearest water-ice and distance, a hazard rating, resource hints, and temperature.
- **Guided tour** — step through all eight sites in order.
- **About panel** — what the data is and how the report is built.

Survival datasets degrade gracefully to bundled samples, so the app always runs — even
offline. Fields without real data are shown as "data unavailable" rather than guessed.

## Quick start

- Install dependencies: `npm install`
- Serve locally at http://localhost:5173: `npm run dev`
- Production build (type-check + bundle to `dist/`): `npm run build`
- Preview the production build: `npm run preview`
- Run the Vitest suite (66 tests): `npm test`

## Configuration

Copy `.env.example` to `.env`. All values are optional — the app runs on live NASA Mars Trek
imagery plus bundled sample data when they are blank. A Cesium ion token
(`VITE_CESIUM_ION_TOKEN`) is **not** required. Never commit your real `.env`.

## Deploy (GitHub Pages)

A GitHub Actions workflow (`.github/workflows/deploy.yml`) builds and publishes to GitHub
Pages on every push to `main`. To enable it:

1. Push this repo to GitHub.
2. In the repo: **Settings -> Pages -> Build and deployment -> Source: GitHub Actions**.
3. The site publishes at `https://<user>.github.io/<repo>/`.

The Vite `base` path is read from the `VITE_BASE` env var in CI (set to `/<repo>/`), so the
build works both locally (`/`) and on Pages.

## Deploy (Vercel)

Vercel is the simplest option — it auto-detects Vite and serves at the domain root.

1. Push this repo to GitHub.
2. On vercel.com: **Add New -> Project -> import this repo -> Deploy** (no settings to change;
   `vercel.json` sets build = `npm run build`, output = `dist`).
3. Or from the CLI: `npx vercel` (preview) / `npx vercel --prod` (production).

No `VITE_BASE` is set on Vercel, so the app builds at base `/` automatically. There is no
backend or database to configure — it is a fully static site.

## Data & attribution

See `docs/data-sources.md` for the NASA/USGS datasets and tools used, and which paths use live
data vs bundled samples.

## AI / SI disclosure

Code and documentation in this repository were written with **AI assistance (Kiro)**. No
AI-generated images, audio, or NASA branding are included. See `docs/ai-tools.md`.

## Submission docs

- `docs/summary.md` — one-line project summary
- `docs/description.md` — detailed project description
- `docs/data-sources.md` — NASA/USGS data + tools
- `docs/demo-script.md` — ~30-second demo script
- `docs/ai-tools.md` — AI/SI disclosure

## Project layout

- `src/config/` — Config_Loader (env to AppConfig)
- `src/data/` — Data_Provider (remote to fallback) + bundled samples + POIs
- `src/geo/` — geodesy helpers (haversine, centroids)
- `src/globe/` — Globe_Renderer (CesiumJS Mars viewer, camera fly-to)
- `src/poi/` — POI_System + marker icons (guided narrative)
- `src/report/` — Survival_Report (report assembly)
- `src/ui/` — UI shell (sites list, info card, guided tour, about)
- `src/layers/` — Layer_Manager (dataset registry; retained, tested)
- `docs/` — NASA Space Apps submission deliverables
