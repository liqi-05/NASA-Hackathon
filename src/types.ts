// Shared domain types for the Interplanetary Survival Guide: Martian Map.

/** A location in Mars planetographic degrees. */
export interface LonLat {
  lon: number;
  lat: number;
}

// --- Minimal GeoJSON aliases (enough for point/polygon vector layers) ---

export type Position = [number, number] | [number, number, number];

export interface PointGeometry {
  type: "Point";
  coordinates: Position;
}
export interface PolygonGeometry {
  type: "Polygon";
  coordinates: Position[][];
}
export interface MultiPolygonGeometry {
  type: "MultiPolygon";
  coordinates: Position[][][];
}
export type Geometry = PointGeometry | PolygonGeometry | MultiPolygonGeometry;

export interface Feature {
  type: "Feature";
  geometry: Geometry;
  properties: Record<string, unknown> | null;
}

export interface FeatureCollection {
  type: "FeatureCollection";
  features: Feature[];
}

// --- Configuration / data-source model ---

/** Reference to a bundled fallback asset shipped with the app. */
export interface FallbackRef {
  /** Logical id matching a file under src/data/samples (without extension). */
  sample: string;
  /** Kind of fallback so the Globe_Renderer knows how to treat it. */
  kind: "geojson" | "imagery" | "terrain";
}

export interface SourceSpec {
  id: string;
  /** From env; undefined => no remote configured. */
  remoteUrl?: string;
  /** True for terrain/imagery via Cesium ion. */
  requiresIonToken?: boolean;
  /** Bundled asset reference — always present. */
  fallback: FallbackRef;
}

export interface AppConfig {
  /** VITE_CESIUM_ION_TOKEN (optional). */
  ionToken?: string;
  sources: Record<string, SourceSpec>;
  /** Non-fatal configuration warnings collected during load. */
  warnings: string[];
}

export type SourceDescriptor =
  | { kind: "remote"; url: string }
  | { kind: "fallback"; ref: FallbackRef };

// --- Layers ---

export type LayerGroup = "essentials" | "hazards" | "resources" | "climate";

export interface LayerDef {
  id: string;
  group: LayerGroup;
  label: string;
  defaultVisible: boolean;
}

// --- POIs ---

/** A labelled quick-fact shown in the site card's stats grid. */
export interface POIFact {
  label: string;
  value: string;
}

export interface POI {
  id: string;
  title: string;
  description: string;
  location: LonLat;
  /** Space-element icon key shown as the clickable marker (see markerIcons). */
  icon?: string;
  /** Short context line, e.g. "NASA · 2021 · Jezero Crater". */
  subtitle?: string;
  /** Key quick-facts rendered as a compact stats grid in the site card. */
  facts?: POIFact[];
  /** One-line talking point for the guided tour. */
  tour?: string;
}

// --- Survival report ---

export type HazardRating = "Low" | "Moderate" | "High";

/** Per-hazard severity on a 0..2 scale (0 none, 1 present, 2 severe). */
export interface HazardSample {
  slopeSeverity: number;
  dustSeverity: number;
  coldSeverity: number;
}

export type Field<T> =
  | { status: "available"; value: T }
  | { status: "unavailable" };

export interface ReportInput {
  location: LonLat;
  elevation?: number;
  nearestWaterIce?: { feature: Feature; distanceKm: number };
  hazardRating?: HazardRating;
  resourceHints?: string[];
  temperatureC?: number;
}

export interface SurvivalReportView {
  location: LonLat;
  elevation: Field<number>;
  nearestWaterIce: Field<{ name: string; distanceKm: number }>;
  hazard: Field<HazardRating>;
  resources: Field<string[]>;
  temperature: Field<number>;
}
