import { describe, it, expect, vi } from "vitest";
import fc from "fast-check";
import { createDataProvider, fallbackData } from "./DataProvider";
import { loadConfig, SOURCE_TEMPLATES } from "../config/loadConfig";
import type { AppConfig } from "../types";

// Layer ids that resolve to a bundled GeoJSON FeatureCollection fallback.
// (basemap/terrain are imagery/terrain fallbacks, not FeatureCollections.)
const GEOJSON_LAYER_IDS = SOURCE_TEMPLATES.filter(
  (t) => t.fallback.kind === "geojson",
).map((t) => t.id);

/** A config whose GeoJSON layers all carry a (bogus) remote URL, forcing a fetch attempt. */
function configWithRemotes(): AppConfig {
  const env: Record<string, string> = {};
  for (const t of SOURCE_TEMPLATES) {
    env[t.urlEnvKey] = `https://remote.invalid/${t.id}.geojson`;
  }
  return loadConfig(env);
}

/** Different ways a remote can be "unavailable", each a fetchFn that never yields usable data. */
const unavailableFetch = {
  // Network-level rejection.
  networkError: () => () => Promise.reject(new Error("network down")),
  // Immediate abort to emulate a timeout firing.
  aborted: () => () =>
    Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
  // Non-OK HTTP status.
  nonOk: (status: number) => () =>
    Promise.resolve({
      ok: false,
      status,
      json: () => Promise.resolve({}),
    } as unknown as Response),
  // OK but the body is not a valid GeoJSON FeatureCollection.
  invalidBody: (body: unknown) => () =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve(body),
    } as unknown as Response),
  // OK but json() itself throws.
  badJson: () => () =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.reject(new SyntaxError("bad json")),
    } as unknown as Response),
};

describe("Feature: interplanetary-survival-guide-martian-map, Property 6: Unavailable remote layers resolve to their fallback dataset", () => {
  // Suppress the expected warning noise from fallback paths.
  vi.spyOn(console, "warn").mockImplementation(() => {});

  // Arbitrary unavailability scenario: picks one of the failure modes above.
  const scenarioArb = fc.oneof(
    fc.constant({ make: unavailableFetch.networkError() }),
    fc.constant({ make: unavailableFetch.aborted() }),
    fc
      .integer({ min: 400, max: 599 })
      .map((status) => ({ make: unavailableFetch.nonOk(status) })),
    fc
      .oneof(
        fc.constant(null),
        fc.constant({}),
        fc.record({ type: fc.constant("Feature") }),
        fc.record({ type: fc.constant("FeatureCollection") }), // missing features[]
        fc.string(),
      )
      .map((body) => ({ make: unavailableFetch.invalidBody(body) })),
    fc.constant({ make: unavailableFetch.badJson() }),
  );

  const layerIdArb = fc.constantFrom(...GEOJSON_LAYER_IDS);

  it("resolves every layer to its bundled fallback and never rejects, for any unavailability mode", async () => {
    await fc.assert(
      fc.asyncProperty(layerIdArb, scenarioArb, async (layerId, scenario) => {
        const config = configWithRemotes();
        const provider = createDataProvider(config, {
          fetchFn: scenario.make as typeof fetch,
          // Small timeout so even a genuinely hanging fetch would resolve fast;
          // the mocked fetchFns here never hang.
          timeoutMs: 20,
        });

        // Must resolve, never reject.
        const result = await provider.getLayerData(layerId);

        // Must equal the bundled fallback FeatureCollection for that layer.
        const expected = fallbackData(config.sources[layerId].fallback.sample);
        expect(result).toBe(expected);
        expect(result.type).toBe("FeatureCollection");
        expect(Array.isArray(result.features)).toBe(true);
      }),
      { numRuns: 150 },
    );
  });

  it("resolves to the bundled fallback with no network call when no remote URL is configured", async () => {
    await fc.assert(
      fc.asyncProperty(layerIdArb, async (layerId) => {
        const config = loadConfig({}); // no remote URLs
        const fetchFn = vi.fn(() => Promise.reject(new Error("should not be called")));
        const provider = createDataProvider(config, {
          fetchFn: fetchFn as unknown as typeof fetch,
        });

        const result = await provider.getLayerData(layerId);

        expect(fetchFn).not.toHaveBeenCalled();
        const expected = fallbackData(config.sources[layerId].fallback.sample);
        expect(result).toBe(expected);
      }),
      { numRuns: 150 },
    );
  });
});
