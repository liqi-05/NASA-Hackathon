import { describe, it, expect } from "vitest";
import { createLayerManager, DEFAULT_LAYERS } from "./LayerManager";
import { assembleReportInput } from "../report/SurvivalReport";
import type { DataProvider } from "../data/DataProvider";
import type { FeatureCollection, LonLat } from "../types";

// Registry/visibility state is pure in-memory when no Cesium Viewer is supplied,
// so a minimal DataProvider stub suffices for the registration assertions. The
// load() assertion tracks which layer ids the provider was asked for.
function stubProvider(spy?: (id: string) => void): DataProvider {
  return {
    getLayerData: async (id: string): Promise<FeatureCollection> => {
      spy?.(id);
      return { type: "FeatureCollection", features: [] };
    },
    resolveImagerySource: () => ({ kind: "fallback", ref: { sample: "", kind: "imagery" } }),
    resolveTerrainSource: () => ({ kind: "fallback", ref: { sample: "", kind: "terrain" } }),
  };
}

describe("Feature: interplanetary-survival-guide-martian-map — climate temperature overlay registry (Req 5.2)", () => {
  it("registers the temperature overlay in the climate group, hidden by default", () => {
    const lm = createLayerManager(stubProvider());
    lm.register(DEFAULT_LAYERS);

    const temperature = lm.defs().find((d) => d.id === "temperature");
    expect(temperature).toBeDefined();
    expect(temperature!.group).toBe("climate");
    expect(temperature!.label).toBe("Temperature Overlay");
    // Hidden by default so the essentials slice is unobstructed on load (Req 5.3).
    expect(temperature!.defaultVisible).toBe(false);
    expect(lm.isVisible("temperature")).toBe(false);
  });

  it("exposes the temperature overlay via the climate group", () => {
    const lm = createLayerManager(stubProvider());
    lm.register(DEFAULT_LAYERS);

    const climateIds = lm.byGroup("climate").map((d) => d.id);
    expect(climateIds).toContain("temperature");
  });

  it("lazy-loads the temperature overlay only once, sourced from the Data_Provider", async () => {
    const requested: string[] = [];
    const lm = createLayerManager(stubProvider((id) => requested.push(id)));
    lm.register(DEFAULT_LAYERS);

    // Nothing is loaded at registration time (lazy).
    expect(requested).not.toContain("temperature");

    // Enabling triggers a single data fetch through the provider.
    await lm.load("temperature");
    await lm.load("temperature");
    expect(requested.filter((id) => id === "temperature")).toHaveLength(1);
  });
});

describe("Feature: interplanetary-survival-guide-martian-map — temperature sampling feeds the report (Req 7.4)", () => {
  const temperature: FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { name: "warm", temperatureC: 12 },
        geometry: { type: "Point", coordinates: [0, 0] },
      },
      {
        type: "Feature",
        properties: { name: "cold", temperatureC: -110 },
        geometry: { type: "Point", coordinates: [0, 80] },
      },
    ],
  };
  const empty: FeatureCollection = { type: "FeatureCollection", features: [] };

  function datasets(temp: FeatureCollection) {
    return {
      waterIce: empty,
      slopes: empty,
      dustStorm: empty,
      extremeCold: empty,
      resources: empty,
      temperature: temp,
    };
  }

  const noElevation = async (_p: LonLat) => undefined;

  it("populates temperatureC from the nearest temperature feature", async () => {
    const near: LonLat = { lon: 0, lat: 1 };
    const input = await assembleReportInput(near, datasets(temperature), noElevation);
    expect(input.temperatureC).toBe(12);
  });

  it("leaves temperatureC undefined when the overlay has no features", async () => {
    const input = await assembleReportInput({ lon: 0, lat: 0 }, datasets(empty), noElevation);
    expect(input.temperatureC).toBeUndefined();
  });
});
