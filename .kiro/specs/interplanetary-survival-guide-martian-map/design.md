# Design Document

## Overview

The Interplanetary Survival Guide: Martian Map is a single-page, static web frontend that renders an interactive 3D Mars globe with CesiumJS and overlays survival-relevant data layers. It has no required backend: the browser loads Mars basemap imagery and MOLA terrain from public tile services and loads vector/overlay data either from remote NASA/USGS sources or, when those are unavailable or unconfigured, from bundled static GeoJSON sample datasets shipped with the app.

The application supports two interaction models on top of the same globe:

1. **Guided narrative** — curated point-of-interest (POI) markers with popups the presenter clicks through.
2. **Click-anywhere Survival Report** — clicking any surface location produces a side-panel report (elevation, nearest water-ice, hazard rating, resource hints, temperature).

The design optimizes for **demo reliability** and **solo-weekend buildability**. The Essentials layers (elevation, water/ice, landing/base sites) are the always-demoable core; hazards, resources, and climate are additive. Every data path has a deterministic fallback so no network failure can produce a blank demo.

### Recommended Stack (for steering `tech.md`)

- **Language:** TypeScript
- **Build tool / dev server:** Vite
- **3D engine:** CesiumJS (`cesium` npm package) + `vite-plugin-cesium`
- **Geospatial math:** lightweight great-circle (haversine) helpers; optional `@turf/turf` only if time allows (not required)
- **Data format:** GeoJSON (vector layers, POIs, sample fallbacks); XYZ/WMTS tile URLs for imagery; quantized-mesh or Cesium ion asset for MOLA terrain
- **Config:** Vite env vars (`import.meta.env.VITE_*`), committed `.env.example`
- **Testing:** Vitest + fast-check (property-based) ; jsdom environment for pure-logic modules
- **Backend:** none required. If a CORS proxy becomes unavoidable for a specific remote source, a tiny optional Vite dev-server proxy entry (or a short-lived Node/Express passthrough) may be added, but the default build ships with no server.

### Mars Data Sources (remote-preferred)

| Purpose | Preferred remote source | Fallback |
| --- | --- | --- |
| Basemap imagery | NASA/USGS Astrogeology Mars tile services or OpenPlanetaryMap (OPM) Mars basemap (XYZ/WMTS) | bundled low-res Mars equirectangular texture as a `SingleTileImageryProvider` |
| Elevation / terrain | MOLA-derived terrain (Cesium ion asset if token present, else a public MOLA quantized-mesh/heightmap endpoint) | flat `EllipsoidTerrainProvider` |
| Water/ice, sites, hazards, resources, climate | Remote GeoJSON/overlay URLs (env-configured) | bundled per-layer GeoJSON under `src/data/samples/` |

Mars is used as the globe ellipsoid (CesiumJS allows configuring the globe's ellipsoid to Mars' radii). All lon/lat values are planetographic degrees on the Mars ellipsoid.

## Architecture

```mermaid
graph TD
    subgraph Browser["Static Frontend (Vite + TS)"]
        Config[Config_Loader]
        DP[Data_Provider]
        GR[Globe_Renderer<br/>CesiumJS Viewer]
        LM[Layer_Manager]
        POI[POI_System]
        SR[Survival_Report]
        UI[UI Shell<br/>toggles + side panel]
    end

    ENV[(Vite env vars<br/>.env)] --> Config
    Config --> GR
    Config --> DP

    DP -->|prefer remote| Remote[(NASA/USGS<br/>tile & GeoJSON)]
    DP -->|fallback| Samples[(Bundled sample<br/>GeoJSON)]

    DP --> LM
    LM --> GR
    POI --> GR
    UI --> LM
    UI --> SR
    GR -->|click lon/lat| SR
    SR --> DP
    SR --> GR

    DP --> POI
```

### Module boundaries

- **Config_Loader** is pure: it maps the env record to a typed `AppConfig`. It performs no I/O beyond reading `import.meta.env` and logs warnings for missing optional values.
- **Data_Provider** is the only module that performs network fetches for layer/overlay data. It owns the remote→fallback decision for every dataset and returns normalized GeoJSON `FeatureCollection`s. Pure selection logic (which source to use) is separated from the async fetch so it can be unit/property tested without the network.
- **Globe_Renderer** wraps the CesiumJS `Viewer`: it configures the Mars ellipsoid, imagery provider, terrain provider, camera control, and exposes `sampleElevation(lonLat)` and `flyTo(lonLat)`. It is the only module that touches Cesium's camera and scene.
- **Layer_Manager** owns the registry of layers and their visibility state. It asks Data_Provider for each layer's data and drives Cesium `DataSource`/primitive visibility. Visibility logic is pure state over a registry.
- **POI_System** builds markers from the curated POI list, manages popups (single-open invariant), and asks Globe_Renderer to frame a selected POI.
- **Survival_Report** assembles a report object for a clicked location by combining Globe_Renderer elevation sampling, a nearest-neighbor query over the water/ice dataset, hazard-rating derivation, and resource/climate lookups. Report assembly is pure given its inputs; absence of any input yields an explicit "data unavailable" field.

## Components and Interfaces

Code examples are TypeScript.

### Config_Loader

```ts
export interface SourceSpec {
  id: string;                 // e.g. "basemap", "waterIce", "slopes"
  remoteUrl?: string;         // from env; undefined => no remote configured
  requiresIonToken?: boolean; // true for terrain/imagery via Cesium ion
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
- Reads `VITE_CESIUM_ION_TOKEN`; if absent, pushes a warning and leaves `ionToken` undefined. Startup continues with sources whose `requiresIonToken` is false.
- Reads every external URL from `VITE_*` env keys into the corresponding `SourceSpec.remoteUrl`. No secret or private URL is hardcoded; only public defaults (e.g. the OPM basemap XYZ template) may appear as literals.
- Every source always has a bundled `fallback`, so a missing env key degrades gracefully rather than failing.

`.env.example` (committed) documents every key, e.g.:

```
# Optional: enables Cesium ion imagery/terrain assets. App runs without it.
VITE_CESIUM_ION_TOKEN=
# Mars basemap XYZ/WMTS template (OpenPlanetaryMap or NASA/USGS). Public, no secret.
VITE_MARS_BASEMAP_URL=
# MOLA terrain endpoint or ion asset id (optional).
VITE_MARS_TERRAIN_URL=
# Per-layer remote GeoJSON/overlay URLs (optional; each falls back to a bundled sample).
VITE_WATER_ICE_URL=
VITE_SITES_URL=
VITE_SLOPES_URL=
VITE_DUST_STORM_URL=
VITE_EXTREME_COLD_URL=
VITE_RESOURCES_URL=
VITE_TEMPERATURE_URL=
```

### Data_Provider

```ts
export type SourceDescriptor =
  | { kind: "remote"; url: string }
  | { kind: "fallback"; ref: FallbackRef };

// Pure selection: decides remote vs fallback from a spec + availability flag.
export function resolveSource(spec: SourceSpec, remoteAvailable: boolean): SourceDescriptor;

export interface DataProvider {
  // Fetches layer data; on any remote failure/unavailability resolves to the
  // bundled fallback GeoJSON. Never rejects for a known layer id.
  getLayerData(layerId: string): Promise<FeatureCollection>;

  // Imagery/terrain source resolution for Globe_Renderer.
  resolveImagerySource(): SourceDescriptor;
  resolveTerrainSource(): SourceDescriptor;
}
```

**Fallback strategy (explicit):**
1. If a source has no `remoteUrl` configured (env key absent), `resolveSource` returns the bundled fallback immediately — no network call.
2. If a `remoteUrl` exists, Data_Provider attempts the fetch with a bounded timeout (e.g. 6s). On a network error, non-OK HTTP status, timeout, or a response that fails GeoJSON validation, it logs a warning and returns the bundled fallback for that layer.
3. For imagery: remote XYZ/WMTS first; on provider error event, swap to the bundled single-tile Mars texture.
4. For terrain: MOLA remote (ion if token present, else public endpoint) first; on failure, `EllipsoidTerrainProvider` (flat) so the globe still renders and stays interactive.
5. Fallback decisions are per-source and independent, so one failing layer never blocks the others. Essentials fallbacks are always bundled, guaranteeing the core demo renders offline.

Bundled fallbacks live in `src/data/samples/*.geojson` and are small, hand-curated, demo-representative datasets.

### Globe_Renderer

```ts
export interface LonLat { lon: number; lat: number } // Mars planetographic degrees

export interface GlobeRenderer {
  init(config: AppConfig, dp: DataProvider): Promise<void>;
  // Terrain-aware elevation sample; resolves undefined if terrain unavailable.
  sampleElevation(p: LonLat): Promise<number | undefined>;
  flyTo(p: LonLat): void;                  // frames a location (POI or click)
  onSurfaceClick(cb: (p: LonLat) => void): void;
}
```

- Configures the `Viewer` with the Mars ellipsoid and disables Earth-specific widgets.
- Imagery and terrain providers chosen via `DataProvider.resolveImagerySource()/resolveTerrainSource()`; both have fallbacks wired.
- `sampleElevation` uses `sampleTerrainMostDetailed` when real terrain is active; with the flat ellipsoid it returns `undefined` (surface is 0 reference, treated as "unavailable" by the report).
- Drag/zoom/rotate are Cesium's built-in `ScreenSpaceCameraController` — no custom code.

### Layer_Manager

```ts
export type LayerGroup = "essentials" | "hazards" | "resources" | "climate";

export interface LayerDef {
  id: string;
  group: LayerGroup;
  label: string;
  defaultVisible: boolean;  // true for essentials
}

export interface LayerManager {
  register(defs: LayerDef[]): void;
  // Loads data via Data_Provider and adds to the Cesium scene.
  load(layerId: string): Promise<void>;
  setVisible(layerId: string, visible: boolean): void;
  isVisible(layerId: string): boolean;
  toggle(layerId: string): void;
}
```

- On init, every `essentials` layer is registered with `defaultVisible = true` and shown; hazards/resources/climate default hidden and load lazily on first enable.
- `setVisible`/`toggle` mutate a pure visibility map and mirror it onto the corresponding Cesium `DataSource.show` / imagery layer `.show`.

### POI_System

```ts
export interface POI {
  id: string;
  title: string;
  description: string;
  location: LonLat;
}

export interface POISystem {
  buildMarkers(pois: POI[]): Marker[];        // one marker per POI (bijection)
  renderPopup(poi: POI): PopupContent;        // includes title + description
  select(poiId: string): void;                // opens popup, closes any other
  dismiss(): void;                            // closes current popup
  openPopupCount(): number;                   // invariant: always 0 or 1
}
```

- Selecting a POI opens its popup, closes any previously open popup (single-open invariant), and calls `GlobeRenderer.flyTo(poi.location)`.

### Survival_Report

```ts
export type Field<T> =
  | { status: "available"; value: T }
  | { status: "unavailable" };

export interface ReportInput {
  location: LonLat;
  elevation?: number;                 // from GlobeRenderer.sampleElevation
  nearestWaterIce?: { feature: Feature; distanceKm: number };
  hazardRating?: HazardRating;        // derived from hazard datasets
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

// Pure. Missing input => that field is { status: "unavailable" }.
export function buildReport(input: ReportInput): SurvivalReportView;
```

**How each value is computed:**

- **Elevation** — `GlobeRenderer.sampleElevation(click)`. If terrain is the flat fallback or sampling fails, the result is `undefined` → elevation field is "data unavailable".
- **Nearest water-ice** — nearest-neighbor over the water/ice `FeatureCollection`. For each feature's point (polygon features use their centroid), compute the great-circle (haversine) distance on the Mars radius from the click; pick the minimum. Returns the feature and distance in km. If the water/ice dataset is empty/unavailable → "data unavailable".

  ```ts
  function nearestWaterIce(click: LonLat, fc: FeatureCollection): { feature: Feature; distanceKm: number } | undefined {
    let best: { feature: Feature; distanceKm: number } | undefined;
    for (const f of fc.features) {
      const d = greatCircleKm(click, featurePoint(f), MARS_RADIUS_KM);
      if (!best || d < best.distanceKm) best = { feature: f, distanceKm: d };
    }
    return best; // undefined only when fc is empty
  }
  ```

- **Hazard rating** — sample each hazard layer's value at the click (point-in-polygon / nearest hazard feature per hazard type: steep slopes, dust-storm-prone, extreme-cold). Map the combined severity to a category: `High` if any hazard is severe, `Moderate` if any is present, else `Low`. Derivation is monotonic — adding or intensifying a hazard never lowers the rating. If no hazard data is available at all → "data unavailable" (distinct from `Low`).

  ```ts
  function deriveHazardRating(h: HazardSample): HazardRating {
    const score = Math.max(h.slopeSeverity, h.dustSeverity, h.coldSeverity); // 0..2
    return score >= 2 ? "High" : score >= 1 ? "Moderate" : "Low";
  }
  ```

- **Resource hints** — lookup of resource features whose polygon/area contains the click (or nearest within a threshold); collect their hint labels. Empty/unavailable → "data unavailable".
- **Temperature** — sample the temperature overlay at the click (nearest grid cell / feature value). Unavailable → "data unavailable".

**Replacement semantics:** The side panel holds a single current report. A new click computes a fresh `ReportInput` and calls `buildReport`, fully replacing the view (last-write-wins). No field from a prior location persists. Late-arriving async results from a superseded click are discarded by comparing against the latest click token.

## Data Models

### Normalized layer data
All vector layers are GeoJSON `FeatureCollection`s. Overlay (temperature) may be either a tiled imagery overlay or a GeoJSON grid; the report path reads the GeoJSON grid form for point sampling.

### POI dataset
Curated `POI[]` shipped as a static JSON/GeoJSON file in `src/data/pois.json`. Always bundled (the guided narrative must never depend on the network).

### Fallback samples
`src/data/samples/{waterIce,sites,slopes,dustStorm,extremeCold,resources,temperature}.geojson` — small curated collections with realistic Mars coordinates for a convincing offline demo.

## Error Handling

| Failure | Handling | User-visible result |
| --- | --- | --- |
| Missing ion token | Config warning; use token-free sources | Globe still renders (public imagery/terrain or fallback) |
| Missing env URL for a layer | `resolveSource` returns fallback, no fetch | Layer renders from bundled sample |
| Remote fetch error/timeout/bad GeoJSON | Log warning, return bundled fallback | Layer renders from bundled sample |
| Remote imagery provider error | Swap to single-tile Mars texture | Globe keeps a Mars basemap |
| Remote/MOLA terrain error | Fall back to flat `EllipsoidTerrainProvider` | Globe interactive; elevation field = "data unavailable" |
| Terrain sample fails for a click | `sampleElevation` resolves `undefined` | Elevation field = "data unavailable"; other fields still shown |
| Empty/absent dataset for a report field | Field marked `{ status: "unavailable" }` | Explicit "data unavailable" for that field only |
| Superseded async click result | Discarded via latest-click token | Panel shows only the newest location |

Principle: **no single failure blanks the demo.** Failures degrade to fallbacks or per-field "data unavailable" indicators while the rest of the app keeps working.

## Submission Deliverables

The NASA Space Apps Challenge submission is reviewed on the project submission page, which requires a project name and short summary, a detailed description, a demo (a 7-slide-max presentation or a 30-second video), a project link, a list of NASA data and resources used, and an AI-tools disclosure; projects are judged on Impact, Creativity, Validity, Relevance, and Presentation. To keep these artifacts versioned alongside the code, they are committed as plain Markdown under a top-level `docs/` folder. These are documentation artifacts with no runtime or testable logic, so they have no correctness properties.

| Artifact | File | Purpose |
| --- | --- | --- |
| Data sources | `docs/data-sources.md` | Lists every NASA/USGS dataset and tool used (Mars basemap imagery, MOLA terrain, water/ice, sites, hazards, resources, climate), each with a link. For each layer, states whether the running demo used real remote NASA/USGS data or the bundled Fallback_Dataset sample, so judges see exactly what is real vs. demo-safe. |
| AI-tools disclosure | `docs/ai-tools.md` | Discloses the AI tools used while building the project, per Space Apps submission rules. |
| Project summary | `docs/summary.md` | The one-sentence, ≤150-character high-level summary used as the project-page tagline. |
| Project description | `docs/description.md` | The detailed description: what the Martian Map does, how it works (essentials-first, fallback-everywhere static Vite/TS/Cesium app with dual interaction), and what was built. |
| Demo script | `docs/demo-script.md` | A ~30-second guided narrative mapped to the curated-POI click-through: an ordered POI-by-POI walkthrough (title → popup talking point → click to next) a presenter reads for a recording or live run. Serves equally as the shot list for a 30-second video or the beats for a ≤7-slide presentation. |

**Mapping to the app:** The demo script's ordered beats correspond one-to-one to entries in the curated POI dataset (`src/data/pois.json`) used by the POI_System guided narrative, so the recorded demo and the in-app guided tour tell the same story. The data-sources document is kept truthful against the actual run: each layer's "real vs. fallback" marking reflects the remote→fallback decision made by Data_Provider (`resolveSource`) under the environment the demo was recorded in.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Source resolution falls back when remote is unavailable

For any source specification, when the remote source is unavailable `resolveSource` returns the bundled fallback descriptor, and when the remote source is available it returns the remote descriptor; it never throws for a valid spec.

**Validates: Requirements 1.4, 1.5**

### Property 2: Configured values originate from the environment

For any environment record, the loaded configuration reads the Cesium ion token from its environment key when present, and every external data source URL in the resulting configuration equals an environment-provided value or a declared public default (no secret URL or token is embedded in source).

**Validates: Requirements 2.1, 2.3**

### Property 3: Startup tolerates an absent ion token

For any environment record lacking the ion token key, `loadConfig` does not throw, leaves the token unset, records a configuration warning, and every source selected as a default requires no ion token.

**Validates: Requirements 2.2**

### Property 4: Essentials layers are visible by default

For any registered layer set, after initialization every layer in the essentials group has visibility equal to true.

**Validates: Requirements 3.1**

### Property 5: Layer visibility reflects the last toggle

For any layer and any finite sequence of show/hide/toggle operations, the layer's reported visibility equals the state produced by the last operation, and applying the same visibility state twice leaves the visibility unchanged (idempotent).

**Validates: Requirements 3.4, 4.2, 5.3**

### Property 6: Unavailable remote layers resolve to their fallback dataset

For any layer descriptor whose remote source is unavailable, `Data_Provider.getLayerData` resolves successfully to the bundled fallback dataset for that layer and never rejects.

**Validates: Requirements 3.5, 4.3, 5.4**

### Property 7: Each POI produces exactly one marker

For any list of curated POIs, `buildMarkers` produces exactly one marker per POI, each marker's coordinates equal its POI's location, and the mapping between POIs and markers is one-to-one by id.

**Validates: Requirements 6.1**

### Property 8: POI popups contain the POI title and description

For any POI, the rendered popup content contains that POI's title text and its descriptive content.

**Validates: Requirements 6.2**

### Property 9: At most one POI popup is open

For any finite sequence of select and dismiss operations on the POI_System, after each operation at most one popup is open, and a dismiss operation results in zero open popups.

**Validates: Requirements 6.4**

### Property 10: Nearest water-ice is a true nearest neighbor

For any non-empty water/ice dataset and any clicked location, the computed nearest water-ice feature is a member of the dataset such that no other member has a strictly smaller great-circle distance, and the reported distance equals the great-circle distance from the location to that feature.

**Validates: Requirements 7.2**

### Property 11: Hazard rating is valid and monotonic

For any hazard sample, `deriveHazardRating` returns a valid category (Low, Moderate, or High); and for any two hazard samples where one dominates the other componentwise, the dominating sample's rating is greater than or equal to the other's.

**Validates: Requirements 7.3**

### Property 12: Report assembly preserves available fields and flags unavailable ones

For any report input where each field is independently present or absent, `buildReport` produces exactly one entry per report field; every present input appears as an available field carrying its value, and every absent input appears as an explicit "data unavailable" field, with no field omitted.

**Validates: Requirements 7.1, 7.4, 7.5**

### Property 13: A new click fully replaces the report

For any sequence of clicked locations, after processing the sequence the displayed report equals the report built for the final location, with no field carried over from any prior location.

**Validates: Requirements 7.6**

## Testing Strategy

A dual approach: property-based tests for universal logic and example/integration tests for wiring and third-party behavior.

### Property-based tests (Vitest + fast-check, ≥100 iterations each)
Cover Properties 1–13 above. Each test is tagged:
`Feature: interplanetary-survival-guide-martian-map, Property {number}: {property_text}`.
Generators produce arbitrary source specs, env records, layer registries, toggle sequences, POI lists, water/ice datasets + query points (including points coincident with and far from features), hazard samples (for dominance/monotonicity), and report inputs with independently present/absent fields.

### Example / edge-case unit tests
- Config emits a warning when the ion token is absent (mock console).
- `.env.example` exists and lists every env key referenced by Config_Loader (smoke test).
- Layer registry contains the specifically named layers: water/ice, landing/base sites (essentials); steep-slopes, dust-storm, extreme-cold (hazards); resource-hints (resources); temperature overlay (climate) — covering Requirements 3.2, 3.3, 4.1, 5.1, 5.2.
- Nearest-water-ice on a single-feature dataset and on a point exactly at a feature.
- Hazard rating boundaries (no-data vs Low, Moderate, High thresholds).

### Integration / smoke tests (manual or lightweight)
- Globe initializes with a Mars imagery layer and a terrain provider (Requirements 1.1, 1.2).
- Camera drag/zoom/rotate respond (Requirement 1.3) — manual smoke, Cesium built-in.
- Selecting a POI calls the camera focus with that POI's coordinates (Requirement 6.3) — spy/mock on `flyTo`.

Pure modules (Config_Loader, Data_Provider selection, Layer_Manager state, POI content, geodesy, hazard derivation, report assembly) are extracted so they are testable without a WebGL/browser context; Cesium-touching code is kept thin and verified by example/mock tests.
