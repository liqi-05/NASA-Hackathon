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

describe("Feature: interplanetary-survival-guide-martian-map — hazards layer registry contents", () => {
  it("registry contains the steep-slopes hazards layer (Req 4.1)", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const slopes = lm.defs().find((d) => d.id === "slopes");
    expect(slopes).toBeDefined();
    expect(slopes!.group).toBe("hazards");
    expect(slopes!.label).toBe("Steep Slopes");
  });

  it("registry contains the dust-storm hazards layer (Req 4.1)", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const dustStorm = lm.defs().find((d) => d.id === "dustStorm");
    expect(dustStorm).toBeDefined();
    expect(dustStorm!.group).toBe("hazards");
    expect(dustStorm!.label).toBe("Dust-Storm-Prone Regions");
  });

  it("registry contains the extreme-cold hazards layer (Req 4.1)", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const extremeCold = lm.defs().find((d) => d.id === "extremeCold");
    expect(extremeCold).toBeDefined();
    expect(extremeCold!.group).toBe("hazards");
    expect(extremeCold!.label).toBe("Extreme-Cold Zones");
  });

  it("all three hazards layers are present in the hazards group", () => {
    const lm = createLayerManager(stubDataProvider);
    lm.register(DEFAULT_LAYERS);

    const hazardsIds = lm.byGroup("hazards").map((d) => d.id);
    expect(hazardsIds).toContain("slopes");
    expect(hazardsIds).toContain("dustStorm");
    expect(hazardsIds).toContain("extremeCold");
  });
});
