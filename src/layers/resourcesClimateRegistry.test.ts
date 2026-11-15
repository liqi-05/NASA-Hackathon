import { describe, it, expect } from "vitest";
import { createLayerManager, DEFAULT_LAYERS } from "./LayerManager";
import type { DataProvider } from "../data/DataProvider";
import type { FeatureCollection } from "../types";

// Visibility/registry state is pure in-memory when no Cesium Viewer is supplied,
// so a minimal DataProvider stub suffices — these assertions exercise only
// register()/defs()/byGroup() and never trigger load().
const stubDataProvider: DataProvider = {
  getLayerData: async (): Promise<FeatureCollection> => ({
    type: "FeatureCollection",
    features: [],
  }),
  resolveImagerySource: () => ({ kind: "fallback", ref: { sample: "", kind: "imagery" } }),
  resolveTerrainSource: () => ({ kind: "fallback", ref: { sample: "", kind: "terrain" } }),
};

describe("Feature: interplanetary-survival-guide-martian-map — resources/climate layer registry contents", () => {
  it("registry contains the named mineral/resource-hints layer (Req 5.1)", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const resources = lm.defs().find((d) => d.id === "resources");
    expect(resources).toBeDefined();
    expect(resources!.group).toBe("resources");
    expect(resources!.label).toBe("Mineral / Resource Hints");
  });

  it("registry contains the named temperature overlay climate layer (Req 5.2)", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const temperature = lm.defs().find((d) => d.id === "temperature");
    expect(temperature).toBeDefined();
    expect(temperature!.group).toBe("climate");
    expect(temperature!.label).toBe("Temperature Overlay");
  });

  it("both layers are present in their respective groups", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const resourceIds = lm.byGroup("resources").map((d) => d.id);
    expect(resourceIds).toContain("resources");

    const climateIds = lm.byGroup("climate").map((d) => d.id);
    expect(climateIds).toContain("temperature");
  });
});
