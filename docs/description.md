# Project Description

## What it is

The **Interplanetary Survival Guide — Martian Map** is a browser-based, interactive 3D globe
of Mars that answers one question for a would-be explorer: *where could a human survive, and
what should they avoid?* Built for the NASA Space Apps Challenge 2026.

## What it does

- Renders Mars as a clean "planet in space" (CesiumJS) using **NASA Mars Trek** imagery —
  the Viking colorized global mosaic for natural colour, with MOLA-derived relief — against a
  starfield backdrop.
- Places **clickable space-element markers** at eight real sites on the surface:
  - **Rover sites** — Jezero Crater (Perseverance), Gale Crater (Curiosity)
  - **Historic landing** — Chryse Planitia (Viking 1)
  - **Base candidate** — Arcadia Planitia
  - **Landmarks / hazards** — Olympus Mons, Valles Marineris, Hellas Planitia, Planum Boreum (north polar ice)
- **Click a marker** (or pick it from the sites list) and the camera flies in to frame the
  site, opening an information card with:
  - mission/landmark **quick-facts** (mission, date, status, key figures), and
  - a **Survival Report** assembled from Mars datasets: nearest water-ice and its distance, a
    hazard rating (slope / dust-storm / cold), resource hints, and temperature.
- A **Guided Tour** steps through all eight sites in order with prev/next, flying the camera
  and narrating each one.
- An **About** panel explains the data and how the survival report is built.

## How it works

- A static TypeScript + Vite single-page app; no backend required.
- A **Data_Provider** prefers live remote sources and falls back to bundled sample GeoJSON for
  the survival datasets, so the app always runs — even offline. Each dataset degrades
  independently.
- A **Config_Loader** reads sources and an optional Cesium ion token from environment
  variables; nothing secret is hardcoded.
- The survival report is assembled from pure, property-tested functions (nearest-neighbour
  geodesy on the Mars radius, a monotonic hazard-rating rule, and field-by-field report
  building). Missing data is shown explicitly as "data unavailable" rather than guessed.

## Tools & tech

- **CesiumJS** — 3D Mars globe, camera fly-to, surface markers.
- **TypeScript + Vite** — build and type safety.
- **Vitest + fast-check** — unit and property-based tests (66 tests; Properties 1–13).
- **NASA Mars Trek** tiles — Viking colour mosaic + MOLA relief.

## What makes it creative

- Reframes raw Mars datasets as a single human question — "can I survive here?" — rather than
  a layer dump.
- The marker → fly-in → facts + report flow turns data exploration into a guided story,
  modelled on modern interactive Mars viewers.
- Honest-by-design: every field either shows real data or says it is unavailable.

## Why it matters

It turns scattered Mars data into one intuitive survivability view — useful for public
outreach, mission-site intuition, and education — and is a foundation for plugging in richer
live NASA data.

## Honesty note

The current build renders Mars on a smooth ellipsoid so surface markers anchor exactly to
their locations; relief is shown through the shaded Viking/MOLA imagery rather than queryable
3D terrain. As a result the report's **elevation** field is shown as "data unavailable" rather
than a fabricated value. Wiring a verified MOLA terrain endpoint to restore live elevation is
a known, documented extension point.
