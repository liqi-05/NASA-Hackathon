# Project Description

## What it is

The **Interplanetary Survival Guide: Martian Map** is a browser-based, interactive 3D globe
of Mars that answers a single question for a would-be explorer: *where could a human survive,
and what should they avoid?* Built for the NASA Space Apps Challenge 2026.

## What it does

- Renders a 3D Mars globe (CesiumJS) with Mars basemap imagery and MOLA-based elevation.
- Overlays survival-relevant data as toggleable layers:
  - **Essentials** — water/ice deposits, candidate landing/base sites (shown by default).
  - **Hazards** — steep slopes, dust-storm-prone regions, extreme-cold zones.
  - **Resources** — mineral/resource hints.
  - **Climate** — temperature.
- Two ways to explore:
  1. **Guided narrative** — curated points of interest with popups for a walkthrough tour.
  2. **Click-anywhere survival report** — click any point to get elevation, the nearest
     water-ice deposit and its distance, a hazard rating, resource hints, and temperature.

## How it works

- A static TypeScript + Vite single-page app; no backend required.
- A **Data_Provider** prefers live NASA/USGS sources and falls back to bundled sample GeoJSON,
  so the demo always runs — even offline. Every layer degrades independently.
- A **Config_Loader** reads sources and an optional Cesium ion token from environment
  variables; nothing secret is hardcoded.
- The survival report is assembled from pure functions (nearest-neighbour geodesy, a
  monotonic hazard-rating rule, and field-by-field report building). Missing data is shown
  explicitly as "data unavailable" rather than guessed.

## What was built

- Config loader, data provider with timeout + fallback, CesiumJS Mars globe renderer,
  layer manager, POI system, survival-report logic, and a UI shell with layer toggles and a
  report side panel.
- Bundled sample datasets using real Mars coordinates.
- A design-first spec (requirements, design, tasks) and submission docs.

## Why it matters

It turns scattered Mars datasets into one intuitive "can I survive here?" view — useful for
outreach, mission-site intuition, and education, and a foundation for plugging in richer live
NASA data.

## Design choices & honesty

- **Essentials-first**: the core demo (globe + water/ice + sites + POIs + report) is complete
  on its own; hazards/resources/climate are additive.
- **Fallback-everywhere**: no single network failure can blank the demo.
- Real MOLA 3D terrain is a known extension point; the current build renders a smooth Mars
  ellipsoid and reports elevation as "data unavailable" when real terrain isn't wired, rather
  than showing fake values.
