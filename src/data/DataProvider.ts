import type {
  AppConfig,
  FeatureCollection,
  SourceDescriptor,
} from "../types";
import { hasRemote, resolveSource } from "./resolveSource";

// Bundled sample GeoJSON, imported statically so they are always available offline.
import waterIce from "./samples/waterIce.geojson";
import sites from "./samples/sites.geojson";
import slopes from "./samples/slopes.geojson";
import dustStorm from "./samples/dustStorm.geojson";
import extremeCold from "./samples/extremeCold.geojson";
import resources from "./samples/resources.geojson";
import temperature from "./samples/temperature.geojson";

const SAMPLES: Record<string, FeatureCollection> = {
  waterIce: waterIce as FeatureCollection,
  sites: sites as FeatureCollection,
  slopes: slopes as FeatureCollection,
  dustStorm: dustStorm as FeatureCollection,
  extremeCold: extremeCold as FeatureCollection,
  resources: resources as FeatureCollection,
  temperature: temperature as FeatureCollection,
};

const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
const DEFAULT_TIMEOUT_MS = 6000;

function isFeatureCollection(v: unknown): v is FeatureCollection {
  return (
    typeof v === "object" &&
    v !== null &&
    (v as { type?: unknown }).type === "FeatureCollection" &&
    Array.isArray((v as { features?: unknown }).features)
  );
}

/** Look up a bundled fallback by sample id; empty collection if unknown. */
export function fallbackData(sample: string): FeatureCollection {
  return SAMPLES[sample] ?? EMPTY_FC;
}

export interface DataProvider {
  getLayerData(layerId: string): Promise<FeatureCollection>;
  resolveImagerySource(): SourceDescriptor;
  resolveTerrainSource(): SourceDescriptor;
}

/**
 * Creates the DataProvider. The only module that performs network fetches for
 * layer data. Every remote failure resolves to the bundled fallback; never
 * rejects for a known layer id.
 */
export function createDataProvider(
  config: AppConfig,
  deps: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): DataProvider {
  const fetchFn = deps.fetchFn ?? globalThis.fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function getLayerData(layerId: string): Promise<FeatureCollection> {
    const spec = config.sources[layerId];
    if (!spec) return EMPTY_FC;

    // No remote configured -> fallback immediately, no network call.
    if (!hasRemote(spec)) {
      return fallbackData(spec.fallback.sample);
    }

    const descriptor = resolveSource(spec, true);
    if (descriptor.kind === "fallback") {
      return fallbackData(spec.fallback.sample);
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let json: unknown;
      try {
        const res = await fetchFn(descriptor.url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        json = await res.json();
      } finally {
        clearTimeout(timer);
      }
      if (!isFeatureCollection(json)) {
        throw new Error("response is not a valid GeoJSON FeatureCollection");
      }
      return json;
    } catch (err) {
      console.warn(
        `[DataProvider] remote fetch for "${layerId}" failed (${String(
          err,
        )}); using bundled fallback.`,
      );
      return fallbackData(spec.fallback.sample);
    }
  }

  function resolveImagerySource(): SourceDescriptor {
    const spec = config.sources.basemap;
    const remoteAvailable = hasRemote(spec);
    return resolveSource(spec, remoteAvailable);
  }

  function resolveTerrainSource(): SourceDescriptor {
    const spec = config.sources.terrain;
    // Terrain via ion needs a token; if required and absent, force fallback.
    const tokenOk = !spec.requiresIonToken || config.ionToken !== undefined;
    const remoteAvailable = hasRemote(spec) && tokenOk;
    return resolveSource(spec, remoteAvailable);
  }

  return { getLayerData, resolveImagerySource, resolveTerrainSource };
}
