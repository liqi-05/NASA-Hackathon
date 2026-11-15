# Design Document

## Overview

The Interplanetary Survival Guide: Martian Map is a single-page, static web frontend that renders an interactive 3D Mars globe with CesiumJS, presented as a clean "planet in space" view in the style of modern Mars viewers (NASA Mars Trek, SatFleet Live, Orbital Radar, azmth.space). It has no required backend: the browser loads Mars basemap imagery and MOLA terrain from NASA's public-domain Mars Trek tile service and loads survival datasets either from remote NASA/USGS sources or, when those are unavailable or unconfigured, from bundled static GeoJSON sample datasets shipped with the app.

The primary interaction is a set of curated, clickable **space-element markers** (points of interest) clamped to the Martian surface. Selecting a marker (by clicking it on the globe or picking it from a sites list) flies the camera in to frame the site and opens a **Site_Card** that combines the POI narrative with a location-specific **Survival_Report** (elevation, nearest water-ice, hazard rating, resource hints, temperature). The survival datasets are used as **report inputs**, not drawn as raw overlays, so the globe view stays uncluttered.

The design optimizes for **demo reliability** and **solo-weekend buildability**. The interactive Mars globe plus the POI markers and their report cards are the always-demoable core; every data path has a deterministic fallback so no network failure can produce a blank demo.

### Revision note (UX realignment)

An earlier revision rendered every survival dataset as a raw on-globe overlay with per-layer show/hide toggles, and offered a click-anywhere-on-the-surface report. User feedback found that cluttered and unfriendly. This revision realigns to the reference viewers: the globe shows only Mars and the curated markers; datasets feed the Survival_Report instead of cluttering the surface; the report is scoped to curated POI selections. The `Layer_Manager` module and its tests are retained in the codebase (it still loads datasets with fallback and holds pure visibility state) but it no longer drives on-globe overlays or UI toggles in the shipped UX.

### Recommended Stack (for steering `tech.md`)

- **Language:** TypeScript
- **Build tool / dev server:** Vite
- **3D engine:** CesiumJS (`cesium` npm package) + `vite-plugin-cesium`
- **Geospatial math:** lightweight great-circle (haversine) helpers
- **Data format:** GeoJSON (survival datasets, POIs, sample fallbacks); WMTS/XYZ tile URLs for imagery; custom heightmap terrain decoded from MOLA DEM tiles
- **Config:** Vite env vars (`import.meta.env.VITE_*`), committed `.env.example`
- **Testing:** Vitest + fast-check (property-based); jsdom environment for pure-logic modules
- **Backend:** none required.

### Mars Data Sources (remote-preferred)

| Purpose | Preferred remote source | Fallback |
| --- | --- | --- |
| Basemap imagery | NASA Mars Trek — Viking Colorized Global Mosaic (`Mars_Viking_MDIM21_ClrMosaic_global_232m`, WMTS `{z}/{y}/{x}`), env-overridable via `VITE_MARS_BASEMAP_URL` | bundled low-res Mars texture as a `SingleTileImageryProvider` |
| Elevation / terrain | NASA Mars Trek — MOLA DEM tiles (`Mars_MGS_MOLA_DEM_mosaic_global_463m_8`, 8-bit grayscale) decoded via a `CustomHeightmapTerrainProvider`; env-overridable via `VITE_MARS_TERRAIN_URL` | flat `EllipsoidTerrainProvider` |
| Survival datasets (water/ice, sites, slopes, dust, cold, resources, temperature) | Remote GeoJSON URLs (env-configured) | bundled per-dataset GeoJSON under `src/data/samples/` |

Mars is the globe ellipsoid (CesiumJS allows configuring the globe's ellipsoid to Mars' radii, ~3396190 m equatorial / ~3376200 m polar). All lon/lat values are planetographic degrees on the Mars ellipsoid. The scene uses a procedural starfield skybox and a thin, dim sky-atmosphere limb halo; ground-atmosphere scattering is disabled so the natural Viking color reads true.

## Architecture

```mermaid
graph TD
    subgraph Browser["Static Frontend (Vite + TS)"]
        Config[Config_Loader]
        DP[Data_Provider]
        GR[Globe_Renderer<br/>CesiumJS Viewer + Mars Trek + MOLA terrain]
        LM[Layer_Manager<br/>dataset loader + pure visibility state]
        POI[POI_System]
        SR[Survival_Report]
        UI[UI Shell<br/>Sites list + Site card]
        ICON[markerIcons<br/>SVG space-element pins]
    end

    ENV[(Vite env vars<br/>.env)] --> Config
    Config --> GR
    Config --> DP

    DP -->|prefer remote| Remote[(NASA Mars Trek +<br/>remote GeoJSON)]
    DP -->|fallback| Samples[(Bundled sample<br/>GeoJSON + textures)]

    DP --> GR
    DP --> SR
    POI --> GR
    ICON --> POI
    UI --> POI
    UI --> SR
    POI -->|select| GR
    POI -->|select| SR
```

### Module boundaries

- **Config_Loader** is pure: it maps the env record to a typed `AppConfig`. It performs no I/O beyond reading `import.meta.env` and logs warnings for missing optional values.
- **Data_Provider** is the only module that performs network fetches for dataset data. It owns the remote→fallback decision for every dataset and returns normalized GeoJSON `FeatureCollection`s, plus imagery/terrain source descriptors. Pure selection logic is separated from async fetch so it can be property-tested without the network.
- **Globe_Renderer** wraps the CesiumJS `Viewer`: it configures the Mars ellipsoid, the Mars Trek imagery provider, the MOLA `CustomHeightmapTerrainProvider`, the deep-space backdrop, and the camera. It owns all Camera_Navigation and exposes `sampleElevation`, `flyTo`, `flyToSite`, `flyToGround`, `onSurfaceClick`, and the Mars `ellipsoid`.
- **marsTerrain** builds the `CustomHeightmapTerrainProvider` that fetches MOLA DEM tiles, decodes 8-bit luminance to metres, and caches tiles; any tile failure yields a flat (zero-height) grid so the globe never breaks.
- **markerIcons** builds POI markers as SVG data URLs (a glassy teardrop pin with a space-element icon), with an `active` variant for the selected marker.
- **Layer_Manager** retains the dataset registry and pure visibility state and loads datasets via Data_Provider with ground clamping. In the shipped UX it is not wired to on-globe overlays or UI toggles; it remains available and tested for optional future layer views.
- **POI_System** manages the curated POIs: builds markers (one per POI), renders card content (title/subtitle/description), and enforces single-selection. Selecting a POI asks Globe_Renderer to fly in and the Survival_Report to compute for that location.
- **Survival_Report** assembles a report for a location by combining Globe_Renderer elevation sampling, a nearest-neighbor query over the water/ice dataset, hazard-rating derivation, and resource/climate lookups. Assembly is pure given its inputs; absence of any input yields an explicit "data unavailable" field. Replacement is last-write-wins via a latest-selection token.

## Components and Interfaces

Code examples are TypeScript.

### Config_Loader

```ts
export interface SourceSpec {
  id: string;                 // e.g. "basemap", "waterIce", "slopes"
  remoteUrl?: string;         // from env; undefined => no remote configured
  requiresIonToken?: boolean; // true for sources via Cesium ion
  fallback: FallbackRef;      // bundled asset reference, always present
}

export interface AppConfig {
  ionToken?: string;                 // VITE_CESIUM_ION_TOKEN (optional)
  sources: Record<string, SourceSpec>;
  warnings: string[];                // non-fatal config warnings collected
}

// Pure. Reads only from the provided env record (import.meta.env in prod).
export function loadConfig(env: Record<string, string | undefined>): AppConfig;
```

Behavior:
- Reads `VITE_CESIUM_ION_TOKEN`; if absent, pushes a warning and leaves `ionToken` undefined. Startup continues with token-free sources (Mars Trek needs no token).
- Reads every external URL from `VITE_*` env keys into the corresponding `SourceSpec.remoteUrl`. No secret or private URL is hardcoded in config. Public Mars Trek defaults live in the Globe_Renderer, not in `loadConfig`, so `loadConfig` stays pure and env-sourced.
- Every source always has a bundled `fallback`, so a missing env key degrades gracefully.

`.env.example` (committed) documents every key: `VITE_CESIUM_ION_TOKEN`, `VITE_MARS_BASEMAP_URL`, `VITE_MARS_TERRAIN_URL`, `VITE_WATER_ICE_URL`, `VITE_SITES_URL`, `VITE_SLOPES_URL`, `VITE_DUST_STORM_URL`, `VITE_EXTREME_COLD_URL`, `VITE_RESOURCES_URL`, `VITE_TEMPERATURE_URL`.

### Data_Provider

```ts
export type SourceDescriptor =
  | { kind: "remote"; url: string }
  | { kind: "fallback"; ref: FallbackRef };

// Pure selection: decides remote vs fallback from a spec + availability flag.
export function resolveSource(spec: SourceSpec, remoteAvailable: boolean): SourceDescriptor;

export interface DataProvider {
  getLayerData(layerId: string): Promise<FeatureCollection>; // never rejects for a known id
  resolveImagerySource(): SourceDescriptor;
  resolveTerrainSource(): SourceDescriptor;
}
```

**Fallback strategy (explicit):**
1. No `remoteUrl` configured → `resolveSource` returns the bundled fallback immediately (no network call).
2. A `remoteUrl` exists → fetch with a bounded timeout (~6s). On network error, non-OK status, timeout, or GeoJSON validation failure, log a warning and return the bundled fallback.
3. Imagery: remote basemap first; on provider error, swap to the bundled single-tile Mars texture.
4. Terrain: MOLA DEM heightmap first; on failure, `EllipsoidTerrainProvider` (flat) so the globe stays interactive.
5. Fallback decisions are per-source and independent.

### Globe_Renderer

```ts
export interface LonLat { lon: number; lat: number } // Mars planetographic degrees

export interface GlobeRenderer {
  init(config: AppConfig, dp: DataProvider): Promise<void>;
  sampleElevation(p: LonLat): Promise<number | undefined>; // undefined if terrain unavailable
  flyTo(p: LonLat): void;        // orbital framing of a location
  flyToSite(p: LonLat): void;    // fly in to a tilted, framed site view
  flyToGround(p: LonLat): void;  // descend to a low, tilted near-surface view
  onSurfaceClick(cb: (p: LonLat) => void): void;
  readonly viewer: Viewer;
  readonly ellipsoid: Ellipsoid; // Mars ellipsoid, for placing surface entities
}
```

- Configures the `Viewer` on the Mars ellipsoid; disables Earth-specific widgets and the credit container.
- Imagery: the NASA Mars Trek Viking colorized mosaic (natural color) via a remote URL or the built-in default; MOLA color-shade overlays are not blended (they tinted the surface). Terrain: the MOLA `CustomHeightmapTerrainProvider` with a gentle vertical exaggeration.
- Backdrop: procedural starfield skybox + thin dim sky-atmosphere halo; ground atmosphere, sun, and moon rendering are off so the natural color reads true and nothing detaches from the planet.
- **Camera_Navigation** stability: `enableCollisionDetection` on, a minimum zoom standoff that keeps the camera above the terrain, depth-test-against-terrain off, and site fly-ins target a safe standoff altitude — so the globe never blanks or clips through the surface.
- `sampleElevation` uses `sampleTerrainMostDetailed` against the live MOLA terrain; returns `undefined` under the flat fallback (treated as "unavailable").
- Drag/zoom/rotate/tilt are Cesium's built-in `ScreenSpaceCameraController`.

### Layer_Manager (retained; not UX-wired)

```ts
export type LayerGroup = "essentials" | "hazards" | "resources" | "climate";
export interface LayerDef { id: string; group: LayerGroup; label: string; defaultVisible: boolean }
export interface LayerManager {
  register(defs: LayerDef[]): void;
  load(layerId: string): Promise<void>;   // loads via Data_Provider, clamps features to ground
  setVisible(layerId: string, visible: boolean): void;
  isVisible(layerId: string): boolean;
  toggle(layerId: string): void;
  defs(): LayerDef[];
  byGroup(group: LayerGroup): LayerDef[];
}
```

- Loads datasets with `clampToGround` so any rendered features sit on the terrain (no floating). Visibility is a pure in-memory map, idempotent under repeated `setVisible`. Retained for tests and optional future overlay views; the shipped UX does not render these as on-globe overlays.

### markerIcons

```ts
export const MARKER_ICON_KEYS: string[];
export function makeMarkerImage(icon: string, active?: boolean): string; // SVG data URL
```

- Returns a glassy teardrop pin with a crisp vector space-element icon (habitat, rover, snowflake, warning, storm, satellite, flag). `active` renders a larger, brighter accent for the selected marker.

### POI_System

```ts
export interface POI {
  id: string; title: string; description: string; location: LonLat;
  icon?: string;     // space-element icon key (markerIcons)
  subtitle?: string; // short context line, e.g. "NASA · 2021 · Perseverance rover"
}
export interface PopupContent {
  poiId: string; title: string; description: string;
  subtitle?: string; icon?: string; location: LonLat;
}
export interface POISystem {
  buildMarkers(pois: POI[]): Marker[];   // one marker per POI (bijection by id)
  renderPopup(poi: POI): PopupContent;   // includes title + description (+ subtitle/icon/location)
  select(poiId: string): void;           // selects, deselecting any other (single-selection)
  dismiss(): void;                       // clears selection
  openPopupCount(): number;              // invariant: always 0 or 1
  openPopupId(): string | undefined;
}
```

- Selecting a POI opens its card, deselects any previously selected POI (single-selection invariant), asks Globe_Renderer to `flyToSite(poi.location)`, and triggers the Survival_Report for that location.

### UI Shell (Sites list + Site card)

- **Sites_List** (left panel): one row per POI (icon + name + subtitle). Clicking a row selects the POI, equivalent to clicking its marker.
- **Site_Card** (right panel): slides in on selection, showing the POI icon, title, subtitle, description, and the Survival_Report. A close control dismisses it and clears the selection. While nothing is selected, the card is hidden and the globe is unobstructed.
- A minimal brand bar and a navigation-hint bar provide context; there are no on-globe layer toggles.

### Survival_Report

```ts
export type Field<T> = { status: "available"; value: T } | { status: "unavailable" };
export interface ReportInput {
  location: LonLat;
  elevation?: number;
  nearestWaterIce?: { feature: Feature; distanceKm: number };
  hazardRating?: HazardRating;
  resourceHints?: string[];
  temperatureC?: number;
}
export type HazardRating = "Low" | "Moderate" | "High";
export interface SurvivalReportView {
  location: LonLat;
  elevation: Field<number>;
  nearestWaterIce: Field<{ name: string; distanceKm: number }>;
  hazard: Field<HazardRating>;
  resources: Field<string[]>;
  temperature: Field<number>;
}
export function buildReport(input: ReportInput): SurvivalReportView; // pure; missing => unavailable
```

**How each value is computed:** elevation from `sampleElevation`; nearest water-ice by minimum great-circle (haversine) distance over the water/ice `FeatureCollection` on the Mars radius; hazard rating as the monotonic max severity (High if any severe, Moderate if any present, else Low; no-data distinct from Low); resource hints and temperature by nearest feature within a sampling radius. Each absent input becomes an explicit "data unavailable" field.

**Replacement semantics:** a single current report; selecting a new location computes a fresh `ReportInput` and calls `buildReport`, fully replacing the view (last-write-wins). Late async results from a superseded selection are discarded via a latest-selection token.

## Data Models

- **Survival datasets** — GeoJSON `FeatureCollection`s (bundled samples under `src/data/samples/`, optionally overridden by remote URLs).
- **POI dataset** — curated `POI[]` in `src/data/pois.json`, each with `icon` and `subtitle`. Always bundled (the narrative never depends on the network).
- **Fallback samples** — `src/data/samples/{waterIce,sites,slopes,dustStorm,extremeCold,resources,temperature}.geojson`.

## Error Handling

| Failure | Handling | User-visible result |
| --- | --- | --- |
| Missing ion token | Config warning; use token-free Mars Trek sources | Globe still renders |
| Missing env URL for a dataset | `resolveSource` returns fallback, no fetch | Dataset served from bundled sample |
| Remote fetch error/timeout/bad GeoJSON | Log warning, return bundled fallback | Dataset served from bundled sample |
| Remote imagery provider error | Swap to single-tile Mars texture | Globe keeps a Mars basemap |
| MOLA terrain / tile error | Flat `EllipsoidTerrainProvider` or flat tile grid | Globe interactive; elevation = "data unavailable" |
| Terrain sample fails for a location | `sampleElevation` resolves `undefined` | Elevation field = "data unavailable"; others still shown |
| Empty/absent dataset for a report field | Field marked `{ status: "unavailable" }` | Explicit "data unavailable" for that field only |
| Superseded async selection result | Discarded via latest-selection token | Card shows only the newest location |
| Camera approaching the surface | Collision detection + minimum-zoom standoff | Globe stays in frame; no blank/clip-through |

Principle: **no single failure blanks the demo.**

## Submission Deliverables

Committed as plain Markdown under `docs/`. These are documentation artifacts with no runtime or testable logic.

| Artifact | File | Purpose |
| --- | --- | --- |
| Data sources | `docs/data-sources.md` | Lists every NASA/USGS dataset and tool (Mars Trek Viking basemap, MOLA terrain, survival datasets), each with a link; states for each path whether the demo used real remote data or the bundled Fallback_Dataset. |
| AI-tools disclosure | `docs/ai-tools.md` | Discloses the AI tools used while building the project. |
| Project summary | `docs/summary.md` | One-sentence, ≤150-character tagline. |
| Project description | `docs/description.md` | What the Martian Map does, how it works, and what was built. |
| Demo script | `docs/demo-script.md` | ~30-second guided narrative mapped one-to-one to the curated POIs in `src/data/pois.json`. |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of the system.*

The pure-logic properties below are unchanged in substance; where a requirement was renumbered in this revision, the "Validates" line is updated. Properties 4 and 5 validate the retained Layer_Manager state module (still present and tested) even though its output is no longer drawn as on-globe overlays in the shipped UX.

### Property 1: Source resolution falls back when remote is unavailable
For any source specification, when the remote source is unavailable `resolveSource` returns the bundled fallback descriptor, and when available it returns the remote descriptor; it never throws for a valid spec.
**Validates: Requirements 1.4, 1.5, 4.2**

### Property 2: Configured values originate from the environment
For any environment record, the loaded configuration reads the Cesium ion token from its environment key when present, and every external data source URL equals an environment-provided value or a declared public default (no secret URL or token embedded in source).
**Validates: Requirements 2.1, 2.3**

### Property 3: Startup tolerates an absent ion token
For any environment record lacking the ion token key, `loadConfig` does not throw, leaves the token unset, records a configuration warning, and every default-selected source requires no ion token.
**Validates: Requirements 2.2**

### Property 4: Essentials layers are visible by default (Layer_Manager state)
For any registered layer set, after initialization every layer in the essentials group has visibility equal to true.
**Validates: Requirements 4.1**

### Property 5: Layer visibility reflects the last toggle (Layer_Manager state)
For any layer and any finite sequence of show/hide/toggle operations, the layer's reported visibility equals the state produced by the last operation, and applying the same visibility state twice is idempotent.
**Validates: Requirements 4.1**

### Property 6: Unavailable remote layers resolve to their fallback dataset
For any dataset whose remote source is unavailable, `Data_Provider.getLayerData` resolves successfully to the bundled fallback dataset and never rejects.
**Validates: Requirements 4.2**

### Property 7: Each POI produces exactly one marker
For any list of curated POIs, `buildMarkers` produces exactly one marker per POI, each marker's coordinates equal its POI's location, and the mapping is one-to-one by id.
**Validates: Requirements 5.1**

### Property 8: POI cards contain the POI title and description
For any POI, the rendered card content contains that POI's title text and its descriptive content.
**Validates: Requirements 6.2**

### Property 9: At most one POI is selected
For any finite sequence of select and dismiss operations on the POI_System, after each operation at most one POI is selected, and a dismiss operation results in zero selected.
**Validates: Requirements 5.5, 6.4**

### Property 10: Nearest water-ice is a true nearest neighbor
For any non-empty water/ice dataset and any location, the computed nearest feature is a member such that no other member has a strictly smaller great-circle distance, and the reported distance equals the great-circle distance from the location to that feature.
**Validates: Requirements 7.2**

### Property 11: Hazard rating is valid and monotonic
For any hazard sample, `deriveHazardRating` returns a valid category (Low, Moderate, or High); and for any two samples where one dominates the other componentwise, the dominating sample's rating is ≥ the other's.
**Validates: Requirements 7.3**

### Property 12: Report assembly preserves available fields and flags unavailable ones
For any report input where each field is independently present or absent, `buildReport` produces exactly one entry per report field; present inputs become available fields carrying their value, absent inputs become explicit "data unavailable", no field omitted.
**Validates: Requirements 7.1, 7.4, 7.5**

### Property 13: A new selection fully replaces the report
For any sequence of selected locations, after processing the sequence the displayed report equals the report built for the final location, with no field carried over from any prior location.
**Validates: Requirements 7.6**

## Testing Strategy

### Property-based tests (Vitest + fast-check, ≥100 iterations each)
Cover Properties 1–13, each tagged `Feature: interplanetary-survival-guide-martian-map, Property {number}: {property_text}`.

### Example / edge-case unit tests
- Config warning when the ion token is absent; `.env.example` lists every env key.
- Layer_Manager registry contents (retained module).
- Nearest-water-ice on single-feature and coincident-point datasets; hazard-rating boundaries.
- `.env.example` key coverage.

### Integration / smoke tests (Cesium mocked)
- Globe initializes with Mars Trek imagery and a MOLA `CustomHeightmapTerrainProvider` (Requirements 1.1, 1.2).
- `flyToSite` frames the location from a mid altitude with a downward tilt (Requirements 3.2, 3.3).
- `flyToGround` descends to a tilted near-surface view; `flyTo` frames from orbit.
- Markers clamp to the surface and the Mars ellipsoid is exposed for placement (Requirement 5.3).

Pure modules are isolated from Cesium so logic is testable without a WebGL/browser context; Cesium-touching code is kept thin and verified by example/mock tests.
