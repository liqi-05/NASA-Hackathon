# Implementation Plan: Interplanetary Survival Guide — Martian Map

## Overview

This plan builds the Martian Map as a static Vite + TypeScript + CesiumJS single-page app with a dual-interaction model (guided POI narrative + click-anywhere Survival Report). It follows a demo-first, fallback-everywhere strategy.

The sequencing delivers a demoable slice as early as possible:

1. **Scaffolding** — Vite/TS/Cesium + Vitest/fast-check, env config, folder structure, sample data.
2. **Config_Loader → Data_Provider → Globe_Renderer** — first demoable slice: an interactive Mars globe with imagery + terrain and graceful fallbacks.
3. **Essentials via Layer_Manager** — the must-have demoable core (elevation display, water/ice, landing/base sites).
4. **POI_System + Survival_Report** — guided narrative and click-anywhere report.
5. **Additive layers (optional)** — Hazards, Resources, Climate, each marked optional so the required-task set alone ships a complete Essentials demo.

Pure logic modules (config, source selection, visibility state, POI content, geodesy, hazard derivation, report assembly) are isolated from Cesium so Properties 1–13 can be property-tested without a WebGL/browser context.

### Revision: UX realignment (tasks 14–17)

Tasks 1–13 built the original essentials-first spec (on-globe layer overlays with toggles + click-anywhere report). Based on user feedback and reference viewers (NASA Mars Trek, SatFleet Live, Orbital Radar, azmth.space), tasks 14–17 realign the product: real NASA Mars Trek natural-color imagery + MOLA 3D terrain, Camera_Navigation fly-to transitions, and a clean "planet + clickable space-element markers" UX where selecting a marker opens a Site_Card (narrative + survival report). Survival datasets became report inputs rather than on-globe overlays, so the raw GeoJSON overlays and layer toggles are no longer in the shipped UI. The `Layer_Manager` module and its tests are retained (it still loads datasets with ground clamping and holds pure visibility state) but are no longer UX-wired. See the updated requirements.md and design.md.

## Tasks

- [x] 1. Set up project scaffolding and shared types
  - [x] 1.1 Initialize Vite + TypeScript project with CesiumJS
    - Create `package.json` with pinned exact versions for `cesium`, `vite`, `vite-plugin-cesium`, `typescript`, `vitest`, `fast-check`, and `jsdom`
    - Configure `vite.config.ts` with `vite-plugin-cesium`; add `tsconfig.json` and `vitest.config.ts` (jsdom environment for pure-logic modules)
    - Create `index.html` and an `src/main.ts` entry stub
    - Create the folder structure per design: `src/`, `src/data/`, `src/data/samples/`, with module placeholders for `config/`, `data/`, `globe/`, `layers/`, `poi/`, `report/`, `geo/`
    - _Requirements: all (project foundation)_

  - [x] 1.2 Define core shared TypeScript types and geodesy helpers
    - Define `LonLat`, GeoJSON `Feature`/`FeatureCollection` aliases, `FallbackRef`, `SourceSpec`, `AppConfig`, `SourceDescriptor`, `LayerGroup`, `LayerDef`, `POI`, `HazardRating`, `Field<T>`, `ReportInput`, `SurvivalReportView` in a shared `src/types.ts`
    - Implement `greatCircleKm(a: LonLat, b: LonLat, radiusKm)` (haversine) and `featurePoint(f)` (point or polygon centroid) in `src/geo/geodesy.ts`, with `MARS_RADIUS_KM` constant
    - _Requirements: 7.2 (geodesy foundation)_

  - [x] 1.3 Write property test for great-circle distance helper
    - Validate symmetry (`d(a,b) == d(b,a)`), non-negativity, and zero distance for identical points
    - Supports Property 10 groundwork
    - _Requirements: 7.2_

  - [x] 1.4 Create `.env.example` and bundled sample datasets
    - Commit `.env.example` documenting every key: `VITE_CESIUM_ION_TOKEN`, `VITE_MARS_BASEMAP_URL`, `VITE_MARS_TERRAIN_URL`, `VITE_WATER_ICE_URL`, `VITE_SITES_URL`, `VITE_SLOPES_URL`, `VITE_DUST_STORM_URL`, `VITE_EXTREME_COLD_URL`, `VITE_RESOURCES_URL`, `VITE_TEMPERATURE_URL`
    - Create small, hand-curated fallback GeoJSON files in `src/data/samples/`: `waterIce`, `sites`, `slopes`, `dustStorm`, `extremeCold`, `resources`, `temperature`, plus `src/data/pois.json` with curated Mars POIs
    - Add a `.gitignore` excluding real `.env` and large datasets; add a `README.md` with install/run/demo instructions
    - _Requirements: 2.4, 3.5, 4.3, 5.4_

- [x] 2. Implement Config_Loader
  - [x] 2.1 Implement pure `loadConfig(env)` → `AppConfig`
    - Read `VITE_CESIUM_ION_TOKEN`; when absent, leave token unset and push a config warning
    - Read every external URL from `VITE_*` keys into each `SourceSpec.remoteUrl`; never hardcode secret URLs (only declared public defaults such as the OPM basemap template)
    - Ensure every source always carries a bundled `fallback` reference
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 2.2 Write property test for environment-sourced config
    - **Property 2: Configured values originate from the environment**
    - **Validates: Requirements 2.1, 2.3**

  - [x] 2.3 Write property test for absent ion token tolerance
    - **Property 3: Startup tolerates an absent ion token**
    - **Validates: Requirements 2.2**

  - [x] 2.4 Write example tests for config warnings and `.env.example` coverage
    - Assert a warning is logged (mock console) when the ion token is absent
    - Smoke test that `.env.example` lists every env key referenced by Config_Loader
    - _Requirements: 2.2, 2.4_

- [x] 3. Implement Data_Provider selection and fetch/fallback logic
  - [x] 3.1 Implement pure `resolveSource(spec, remoteAvailable)` and imagery/terrain resolvers
    - Return remote descriptor when available, bundled fallback when not; never throw for a valid spec
    - Return fallback immediately when `remoteUrl` is absent (no network call)
    - _Requirements: 1.4, 1.5_

  - [x] 3.2 Write property test for source resolution fallback
    - **Property 1: Source resolution falls back when remote is unavailable**
    - **Validates: Requirements 1.4, 1.5**

  - [x] 3.3 Implement async `getLayerData(layerId)` with bounded-timeout fetch and fallback
    - Attempt remote fetch with a bounded timeout (~6s); on network error, non-OK status, timeout, or GeoJSON validation failure, log a warning and return the bundled fallback
    - Guarantee the method never rejects for a known layer id; fallback decisions are per-source and independent
    - _Requirements: 3.5, 4.3, 5.4_

  - [x] 3.4 Write property test for unavailable-remote fallback resolution
    - **Property 6: Unavailable remote layers resolve to their fallback dataset**
    - **Validates: Requirements 3.5, 4.3, 5.4**

- [x] 4. Implement Globe_Renderer (first demoable slice)
  - [x] 4.1 Implement Mars globe init with imagery + terrain and fallbacks
    - Configure the Cesium `Viewer` with the Mars ellipsoid radii; disable Earth-specific widgets
    - Wire imagery via `resolveImagerySource()`; on provider error swap to the bundled single-tile Mars texture
    - Wire terrain via `resolveTerrainSource()` (ion asset if token present, else public MOLA endpoint); on failure fall back to `EllipsoidTerrainProvider`
    - Enable built-in drag/zoom/rotate via `ScreenSpaceCameraController` (no custom code)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 4.2 Implement `sampleElevation`, `flyTo`, and `onSurfaceClick`
    - `sampleElevation` uses `sampleTerrainMostDetailed` with real terrain; resolves `undefined` under the flat fallback
    - `flyTo(lonLat)` frames a location; `onSurfaceClick(cb)` emits clicked Mars planetographic lon/lat
    - _Requirements: 1.3, 7.1_

  - [x] 4.3 Write integration/smoke tests for globe init and camera focus
    - Assert the globe initializes with a Mars imagery layer and a terrain provider (mock providers)
    - Spy on `flyTo` to assert camera focus is invoked with provided coordinates
    - _Requirements: 1.1, 1.2, 6.3_

- [x] 5. Checkpoint — interactive Mars globe demoable
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement Layer_Manager and Essentials layers (must-have core)
  - [x] 6.1 Implement Layer_Manager registry and pure visibility state
    - Implement `register`, `load`, `setVisible`, `isVisible`, `toggle` over a pure visibility map mirrored onto Cesium `DataSource.show` / imagery `.show`
    - On init, register essentials with `defaultVisible = true` and show them; hazards/resources/climate default hidden and load lazily on first enable
    - Register the specifically named layers: water/ice and landing/base sites (essentials)
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 6.2 Write property test for essentials default visibility
    - **Property 4: Essentials layers are visible by default**
    - **Validates: Requirements 3.1**

  - [x] 6.3 Write property test for visibility reflecting the last toggle
    - **Property 5: Layer visibility reflects the last toggle**
    - **Validates: Requirements 3.4, 4.2, 5.3**

  - [x] 6.4 Build UI shell with layer toggles and side panel container
    - Render grouped layer toggle controls (essentials shown, other groups collapsible) wired to `Layer_Manager.toggle`
    - Provide the side-panel container that will host the Survival_Report
    - _Requirements: 3.1, 3.4_

  - [x] 6.5 Write example test for the essentials layer registry contents
    - Assert registry contains the named essentials layers (water/ice, landing/base sites)
    - _Requirements: 3.2, 3.3_

- [x] 7. Implement POI_System (guided narrative)
  - [x] 7.1 Implement marker building, popups, and selection
    - `buildMarkers(pois)` produces exactly one marker per POI (one-to-one by id, coordinates match)
    - `renderPopup(poi)` includes the POI title and description
    - `select(poiId)` opens its popup, closes any previously open popup (single-open invariant), and calls `GlobeRenderer.flyTo(poi.location)`; `dismiss()` closes the current popup; `openPopupCount()` is always 0 or 1
    - Render a marker for each curated POI on load
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 7.2 Write property test for POI-to-marker bijection
    - **Property 7: Each POI produces exactly one marker**
    - **Validates: Requirements 6.1**

  - [x] 7.3 Write property test for popup content
    - **Property 8: POI popups contain the POI title and description**
    - **Validates: Requirements 6.2**

  - [x] 7.4 Write property test for single-open popup invariant
    - **Property 9: At most one POI popup is open**
    - **Validates: Requirements 6.4**

- [x] 8. Implement Survival_Report (click-anywhere)
  - [x] 8.1 Implement nearest-water-ice and hazard-rating derivation
    - `nearestWaterIce(click, fc)` returns the true nearest feature and its great-circle distance in km; `undefined` only when the collection is empty
    - `deriveHazardRating(sample)` maps combined severity to Low/Moderate/High (monotonic; High if any severe, Moderate if any present, else Low); no-data is distinct from Low
    - _Requirements: 7.2, 7.3_

  - [x] 8.2 Write property test for nearest water-ice
    - **Property 10: Nearest water-ice is a true nearest neighbor**
    - **Validates: Requirements 7.2**

  - [x] 8.3 Write property test for hazard rating validity and monotonicity
    - **Property 11: Hazard rating is valid and monotonic**
    - **Validates: Requirements 7.3**

  - [x] 8.4 Implement pure `buildReport(input)` → `SurvivalReportView`
    - Produce exactly one entry per report field; present inputs become available fields, absent inputs become explicit "data unavailable"; no field omitted
    - _Requirements: 7.1, 7.4, 7.5_

  - [x] 8.5 Write property test for report assembly
    - **Property 12: Report assembly preserves available fields and flags unavailable ones**
    - **Validates: Requirements 7.1, 7.4, 7.5**

  - [x] 8.6 Wire click handling, report assembly, and replacement semantics
    - On surface click, gather elevation (via `sampleElevation`), nearest water-ice, hazard rating, resource hints, and temperature into a `ReportInput`, call `buildReport`, and render into the side panel
    - Enforce last-write-wins: a new click fully replaces the view; discard late async results from superseded clicks via a latest-click token
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [x] 8.7 Write property test for report replacement
    - **Property 13: A new click fully replaces the report**
    - **Validates: Requirements 7.6**

  - [x] 8.8 Write example/edge-case tests for report inputs
    - Nearest water-ice on a single-feature dataset and on a point exactly at a feature
    - Hazard rating boundaries (no-data vs Low, Moderate, High thresholds)
    - _Requirements: 7.2, 7.3, 7.5_

- [x] 9. Checkpoint — Essentials demo complete (globe + essentials + POIs + report)
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Implement Hazards layers (additive)
  - [x] 10.1 Register and render Hazards layers via Layer_Manager
    - Register and render steep-slopes, dust-storm-prone, and extreme-cold layers (hidden by default, lazy load on enable) with Data_Provider fallback
    - Feed hazard samples into `deriveHazardRating` for the Survival_Report hazard field
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 10.2 Write example test for the hazards layer registry contents
    - Assert registry contains steep-slopes, dust-storm, and extreme-cold layers
    - _Requirements: 4.1_

- [x] 11. Implement Resources and Climate layers (additive)
  - [x] 11.1 Register and render Resources layer via Layer_Manager
    - Register and render the mineral/resource-hints layer (hidden by default, lazy load) with Data_Provider fallback; feed resource hints into the report
    - _Requirements: 5.1, 5.3, 5.4, 7.4_

  - [x] 11.2 Register and render Climate temperature overlay via Layer_Manager
    - Register and render the temperature overlay (hidden by default, lazy load) with Data_Provider fallback; feed temperature sampling into the report
    - _Requirements: 5.2, 5.3, 5.4, 7.4_

  - [x] 11.3 Write example test for resources/climate layer registry contents
    - Assert registry contains the resource-hints and temperature overlay layers
    - _Requirements: 5.1, 5.2_

- [x] 12. Produce NASA Space Apps submission deliverables under `docs/`
  - [x] 12.1 Write the data-sources and AI-tools disclosure documents
    - Create `docs/data-sources.md` listing every NASA/USGS dataset and tool used (Mars basemap imagery, MOLA terrain, water/ice, sites, hazards, resources, climate), each with a link; for each layer, mark whether the demo used real remote NASA/USGS data or the bundled Fallback_Dataset sample (reflecting the Data_Provider `resolveSource` decision)
    - Create `docs/ai-tools.md` disclosing the AI tools used while building the project
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [x] 12.2 Write the project summary, description, and demo script documents
    - Create `docs/summary.md` with a one-sentence, ≤150-character high-level project summary
    - Create `docs/description.md` detailing what the Martian Map does, how it works (essentials-first, fallback-everywhere, dual interaction), and what was built
    - Create `docs/demo-script.md` with a ~30-second guided narrative whose ordered beats map one-to-one to the curated POIs in `src/data/pois.json`
    - _Requirements: 8.1, 8.5, 8.6, 8.7_

- [x] 13. Final checkpoint — wire-up and full verification
  - [x] 13.1 Wire all modules together in the app entry point
    - In `src/main.ts`, load config, construct Data_Provider, initialize Globe_Renderer, register/load Essentials via Layer_Manager, build POIs, and attach the Survival_Report click handler and UI toggles — no orphaned modules
    - _Requirements: 1.1, 2.1, 3.1, 6.1, 7.1_

  - [x] 13.2 Checkpoint — ensure all tests pass
    - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Realign globe to NASA Mars Trek (natural-color 3D Mars)
  - [x] 14.1 Wire real Mars Trek imagery and MOLA terrain
    - Load the NASA Mars Trek Viking colorized global mosaic as the natural-color basemap (built-in public default, env-overridable via `VITE_MARS_BASEMAP_URL`); do not blend the MOLA color-shade overlay (it tinted the surface pastel)
    - Implement `src/globe/marsTerrain.ts`: a `CustomHeightmapTerrainProvider` that fetches NASA Mars Trek MOLA DEM tiles, decodes 8-bit luminance to metres, caches tiles, and returns flat heights on any tile failure
    - Make `sampleElevation` return real heights from the live MOLA terrain
    - _Requirements: 1.1, 1.2, 1.4, 1.5_

  - [x] 14.2 Deep-space backdrop and natural-color tuning
    - Add a procedural starfield skybox and a thin, dim sky-atmosphere limb halo
    - Disable ground-atmosphere scattering, sun, and moon rendering so the natural Viking color reads true across the whole disc
    - Add a "Loading Martian surface…" overlay that fades out once the globe is ready
    - _Requirements: 1.1, 1.6, 1.7_

  - [x] 14.3 Update globe smoke tests for Mars Trek imagery + MOLA terrain
    - Assert init uses the configured/Viking imagery and applies a `CustomHeightmapTerrainProvider`; extend the Cesium mock for the new surface
    - _Requirements: 1.1, 1.2_

- [x] 15. Implement Camera_Navigation (fly-to + stability)
  - [x] 15.1 Implement `flyTo`, `flyToSite`, and `flyToGround`
    - `flyTo` frames a location from orbit; `flyToSite` flies in to a tilted, framed site view at a safe standoff altitude; `flyToGround` descends to a low, tilted near-surface oblique view
    - Expose the Mars `ellipsoid` from the Globe_Renderer so callers place surface entities on Mars (not Earth) radii
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 15.2 Stabilize the camera so the globe never blanks or clips
    - Enable collision detection, set a minimum-zoom standoff that keeps the camera above the terrain, turn off depth-test-against-terrain, and use a gentle vertical exaggeration — fixing the blank/flicker/clip-through glitch
    - _Requirements: 1.3, 3.4_

  - [x] 15.3 Write smoke tests for camera fly-to behaviors
    - Assert `flyToSite` frames the location from a mid altitude with a downward tilt; `flyTo`/`flyToGround` behave per contract
    - _Requirements: 3.2, 3.3_

- [x] 16. Rework POI interaction to space-element markers + Site_Card
  - [x] 16.1 Implement space-element marker icons
    - Add `src/poi/markerIcons.ts`: `makeMarkerImage(icon, active)` returning a glassy teardrop SVG pin with a crisp vector space-element icon (habitat, rover, snowflake, warning, storm, satellite, flag) and an active (selected) variant
    - Extend POI data with `icon` and `subtitle`; carry them through `PopupContent`
    - _Requirements: 5.2, 6.2_

  - [x] 16.2 Render markers clamped to the surface with selection highlight
    - Render one marker per POI clamped to the terrain using the Mars ellipsoid, so markers sit on the surface and the planet occludes far-side markers (no floating ring); fix the earlier Earth-ellipsoid placement bug
    - On select, swap the active marker art to the highlighted variant
    - Pick a marker to select it; clicking empty space/surface dismisses the selection
    - _Requirements: 5.1, 5.3, 5.4, 5.5, 5.6_

  - [x] 16.3 Build the Sites_List + Site_Card UI shell
    - Replace the layer-toggle panel with a Sites_List (icon + name + subtitle) whose rows select a POI
    - Build the Site_Card that slides in on selection with the POI icon/title/subtitle/description and the Survival_Report; a close control clears the selection; hidden while nothing is selected
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 16.4 Scope the Survival_Report to POI selections
    - On POI selection, fly in and compute the report for that POI's location; render it inside the Site_Card; keep last-write-wins replacement
    - Use the Survival_Datasets as report inputs only (no raw on-globe overlays); retain Layer_Manager and its tests but do not wire it to the UI
    - _Requirements: 4.1, 4.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [x] 17. Final checkpoint — realigned UX verification
  - [x] 17.1 Re-verify the full suite, typecheck, and build after realignment
    - Ensure `vitest run`, `tsc --noEmit`, and `vite build` all pass; confirm the dev server starts clean
    - _Requirements: 1.1, 3.2, 5.1, 6.1, 7.1_

## Notes

- Tasks 1–13 delivered the original essentials-first product. Tasks 14–17 realign it to the current UX (NASA Mars Trek natural-color 3D globe + camera fly-to + clickable space-element POI markers + Site_Card with survival report); all of 14–17 are complete. Survival datasets are now report inputs, not on-globe overlays.
- Property tests use Vitest + fast-check at ≥100 iterations, each tagged `Feature: interplanetary-survival-guide-martian-map, Property {number}: {property_text}`.
- Property sub-tasks are placed next to the implementation they validate to catch errors early. Every property task references a specific property from the design and the requirements it checks.
- Checkpoints provide incremental validation at the globe slice, the Essentials demo, and final wire-up.
- Pure modules are isolated from Cesium so logic is testable without a WebGL/browser context; Cesium-touching code is kept thin and verified via example/mock tests.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.4"] },
    { "id": 2, "tasks": ["1.3", "2.1", "3.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4", "3.2", "3.3", "4.1"] },
    { "id": 4, "tasks": ["3.4", "4.2", "6.1", "7.1", "8.1"] },
    { "id": 5, "tasks": ["4.3", "6.2", "6.3", "6.4", "7.2", "7.3", "7.4", "8.2", "8.3", "8.4"] },
    { "id": 6, "tasks": ["6.5", "8.5", "8.6", "10.1", "11.1", "11.2"] },
    { "id": 7, "tasks": ["8.7", "8.8", "10.2", "11.3", "12.1", "12.2"] },
    { "id": 8, "tasks": ["13.1"] },
    { "id": 9, "tasks": ["14.1"] },
    { "id": 10, "tasks": ["14.2", "14.3", "15.1"] },
    { "id": 11, "tasks": ["15.2", "15.3", "16.1"] },
    { "id": 12, "tasks": ["16.2", "16.3", "16.4"] },
    { "id": 13, "tasks": ["17.1"] }
  ]
}
```
