# Data Sources & Attribution

NASA/USGS data and tools this project draws on. For imagery the app loads **live NASA Mars
Trek** tiles by default; for the survival datasets it prefers live remote sources (configured
via `.env`) and falls back to bundled sample data when a source is not configured or
unreachable, so the demo always runs.

## NASA / USGS data

| Purpose | Source | Live in this build? |
| --- | --- | --- |
| Mars basemap imagery (natural colour) | **NASA Mars Trek — Viking Colorized Global Mosaic** (MDIM 2.1, NASA/USGS Astrogeology) | **Live** (NASA Mars Trek WMTS tiles) |
| Surface relief / shading | **NASA Mars Trek — MGS MOLA colour-shaded relief / DEM** | **Live** imagery (used for colour/relief; not queryable 3D terrain) |
| Elevation (queryable) | Mars Orbiter Laser Altimeter (MOLA), Mars Global Surveyor | Not live — reported as "data unavailable" (smooth-ellipsoid build; documented extension point) |
| Candidate landing / base sites | NASA mission landing sites + human-exploration zone studies | Bundled sample (`src/data/samples/sites.geojson`) |
| Water / ice deposits | NASA/USGS subsurface-ice & polar studies (e.g. SHARAD/MRO) | Bundled sample (`src/data/samples/waterIce.geojson`) |
| Steep slopes | Derived from MOLA/HRSC topography | Bundled sample (`src/data/samples/slopes.geojson`) |
| Dust-storm-prone regions | Mars climate / dust-storm literature (MRO, Viking) | Bundled sample (`src/data/samples/dustStorm.geojson`) |
| Extreme-cold zones | MOLA/TES-derived surface-temperature regimes | Bundled sample (`src/data/samples/extremeCold.geojson`) |
| Mineral / resource hints | CRISM/OMEGA mineralogy (hematite, clays, carbonates) | Bundled sample (`src/data/samples/resources.geojson`) |
| Temperature | Mars surface-temperature datasets (TES / climate models) | Bundled sample (`src/data/samples/temperature.geojson`) |

### Links

- NASA Mars Trek — https://trek.nasa.gov/mars/
- Viking Colorized Global Mosaic (tile sample) — https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm/0/0/0.jpg
- MGS MOLA colour-shaded relief (tile sample) — https://trek.nasa.gov/tiles/Mars/EQ/Mars_MGS_MOLA_ClrShade_merge_global_463m/1.0.0/default/default028mm/0/0/0.jpg
- NASA Mars Exploration (mission landing sites) — https://mars.nasa.gov/

> The bundled samples are small, hand-curated collections using real, well-known Mars
> coordinates (Jezero, Gale, Chryse, Arcadia, Planum Boreum, Olympus Mons, Valles Marineris,
> Hellas) so the demo is representative even offline. To run a dataset on fully live data, set
> the matching `VITE_*_URL` variable in `.env` to a hosted GeoJSON endpoint.

## Tools & libraries (non-NASA)

- **CesiumJS** — 3D globe rendering — https://cesium.com/platform/cesiumjs/
- **Vite** + **TypeScript** — build & type safety — https://vitejs.dev/
- **Vitest** + **fast-check** — testing (unit + property-based) — https://fast-check.dev/
- **Inter** typeface (SIL Open Font License) — https://rsms.me/inter/

## How to extend with live data

1. Host each survival dataset as GeoJSON (or point to an existing NASA/USGS service).
2. Set the corresponding `VITE_*_URL` in `.env`.
3. For queryable elevation, supply a MOLA quantized-mesh terrain endpoint or a Cesium ion
   asset id plus `VITE_CESIUM_ION_TOKEN`.
