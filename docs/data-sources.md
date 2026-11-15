# Data Sources & Attribution

NASA/USGS data and tools this project draws on. The app prefers live remote sources
(configured via `.env`) and falls back to bundled sample data when a source is not
configured or unreachable, so the demo always runs.

## NASA / USGS datasets

| Layer | Source | Live in this build? |
| --- | --- | --- |
| Mars basemap imagery | NASA/USGS Astrogeology Mars tile services; OpenPlanetaryMap (OPM) Mars basemap | Bundled fallback (configure `VITE_MARS_BASEMAP_URL` to enable live) |
| Elevation / terrain | Mars Orbiter Laser Altimeter (MOLA) — Mars Global Surveyor | Flat-ellipsoid fallback (real MOLA terrain needs a verified endpoint / Cesium ion asset) |
| Water / ice deposits | Derived from NASA/USGS studies (e.g. SHARAD/MRO subsurface ice, polar caps) | Bundled sample (`src/data/samples/waterIce.geojson`) |
| Candidate landing / base sites | NASA mission landing sites + published human-exploration zone studies | Bundled sample (`src/data/samples/sites.geojson`) |
| Steep slopes | Derived from MOLA/HRSC topography | Bundled sample (`src/data/samples/slopes.geojson`) |
| Dust-storm-prone regions | Mars climate / dust storm literature (MRO, Viking) | Bundled sample (`src/data/samples/dustStorm.geojson`) |
| Extreme-cold zones | MOLA/TES-derived surface temperature regimes | Bundled sample (`src/data/samples/extremeCold.geojson`) |
| Mineral / resource hints | CRISM/OMEGA mineralogy (hematite, clays, carbonates) | Bundled sample (`src/data/samples/resources.geojson`) |
| Temperature overlay | Mars surface temperature datasets (TES / climate models) | Bundled sample (`src/data/samples/temperature.geojson`) |

> The bundled samples are small, hand-curated collections using real, well-known Mars
> coordinates (Jezero, Gale, Planum Boreum, Valles Marineris, Hellas, etc.) so the demo is
> representative even offline. To run on fully live data, set the matching `VITE_*_URL`
> variables in `.env` to hosted GeoJSON/tile endpoints.

Content describing these datasets was summarized for brevity; consult the original NASA/USGS
sources for authoritative data.

## Tools & libraries

- **CesiumJS** — 3D globe rendering.
- **Vite** + **TypeScript** — build and type safety.
- **Vitest** + **fast-check** — testing (unit + property-based).

## How to extend with live data

1. Host each layer as GeoJSON (or point to an existing NASA/USGS service).
2. Set the corresponding `VITE_*_URL` in `.env`.
3. For terrain, supply a MOLA quantized-mesh endpoint or a Cesium ion asset id plus
   `VITE_CESIUM_ION_TOKEN`.
