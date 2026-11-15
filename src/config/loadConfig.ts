import type { AppConfig, FallbackRef, SourceSpec } from "../types";

/** Env var name for the Cesium ion token. */
export const ION_TOKEN_KEY = "VITE_CESIUM_ION_TOKEN";

/**
 * Declarative map of every data source: its env key for the remote URL, whether
 * it needs an ion token, and its bundled fallback. This is the single source of
 * truth for what the app can load.
 */
interface SourceTemplate {
  id: string;
  urlEnvKey: string;
  requiresIonToken?: boolean;
  fallback: FallbackRef;
}

export const SOURCE_TEMPLATES: SourceTemplate[] = [
  { id: "basemap", urlEnvKey: "VITE_MARS_BASEMAP_URL", fallback: { sample: "basemap", kind: "imagery" } },
  { id: "terrain", urlEnvKey: "VITE_MARS_TERRAIN_URL", requiresIonToken: false, fallback: { sample: "terrain", kind: "terrain" } },
  { id: "waterIce", urlEnvKey: "VITE_WATER_ICE_URL", fallback: { sample: "waterIce", kind: "geojson" } },
  { id: "sites", urlEnvKey: "VITE_SITES_URL", fallback: { sample: "sites", kind: "geojson" } },
  { id: "slopes", urlEnvKey: "VITE_SLOPES_URL", fallback: { sample: "slopes", kind: "geojson" } },
  { id: "dustStorm", urlEnvKey: "VITE_DUST_STORM_URL", fallback: { sample: "dustStorm", kind: "geojson" } },
  { id: "extremeCold", urlEnvKey: "VITE_EXTREME_COLD_URL", fallback: { sample: "extremeCold", kind: "geojson" } },
  { id: "resources", urlEnvKey: "VITE_RESOURCES_URL", fallback: { sample: "resources", kind: "geojson" } },
  { id: "temperature", urlEnvKey: "VITE_TEMPERATURE_URL", fallback: { sample: "temperature", kind: "geojson" } },
];

/** Every env key this loader reads. Used by tests and the .env.example smoke check. */
export const ENV_KEYS: string[] = [
  ION_TOKEN_KEY,
  ...SOURCE_TEMPLATES.map((t) => t.urlEnvKey),
];

function nonEmpty(v: string | undefined): string | undefined {
  if (v === undefined) return undefined;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Pure. Maps an environment record to a typed AppConfig.
 * - Reads the ion token when present; warns and leaves it unset otherwise.
 * - Reads each external URL from its env key; never embeds secret URLs.
 * - Every source always carries a bundled fallback, so missing env degrades gracefully.
 */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const warnings: string[] = [];

  const ionToken = nonEmpty(env[ION_TOKEN_KEY]);
  if (ionToken === undefined) {
    warnings.push(
      `${ION_TOKEN_KEY} not set — using token-free data sources and bundled fallbacks.`,
    );
  }

  const sources: Record<string, SourceSpec> = {};
  for (const t of SOURCE_TEMPLATES) {
    const remoteUrl = nonEmpty(env[t.urlEnvKey]);
    sources[t.id] = {
      id: t.id,
      remoteUrl,
      requiresIonToken: t.requiresIonToken ?? false,
      fallback: t.fallback,
    };
  }

  return { ionToken, sources, warnings };
}
