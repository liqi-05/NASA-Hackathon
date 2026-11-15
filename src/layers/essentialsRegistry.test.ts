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

describe("Feature: interplanetary-survival-guide-martian-map — essentials layer registry contents", () => {
  it("registry contains the named water/ice essentials layer (Req 3.2)", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const waterIce = lm.defs().find((d) => d.id === "waterIce");
    expect(waterIce).toBeDefined();
    expect(waterIce!.group).toBe("essentials");
    expect(waterIce!.label).toBe("Water / Ice Deposits");
  });

  it("registry contains the named landing/base sites essentials layer (Req 3.3)", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const sites = lm.defs().find((d) => d.id === "sites");
    expect(sites).toBeDefined();
    expect(sites!.group).toBe("essentials");
    expect(sites!.label).toBe("Landing / Base Sites");
  });

  it("both essentials layers are present in the essentials group", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const essentialsIds = lm.byGroup("essentials").map((d) => d.id);
    expect(essentialsIds).toContain("waterIce");
    expect(essentialsIds).toContain("sites");
  });
});
