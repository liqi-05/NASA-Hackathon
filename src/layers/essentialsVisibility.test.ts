import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createLayerManager } from "./LayerManager";
import type { DataProvider } from "../data/DataProvider";
import type { FeatureCollection, LayerDef, LayerGroup } from "../types";

// Visibility is pure in-memory state when no Cesium Viewer is supplied, so a
// minimal DataProvider stub suffices — register/isVisible never call load().
const stubDataProvider: DataProvider = {
  getLayerData: async (): Promise<FeatureCollection> => ({
    type: "FeatureCollection",
    features: [],
  }),
  resolveImagerySource: () => ({ kind: "fallback", ref: { sample: "", kind: "imagery" } }),
  resolveTerrainSource: () => ({ kind: "fallback", ref: { sample: "", kind: "terrain" } }),
};

const NON_ESSENTIAL_GROUPS: LayerGroup[] = ["hazards", "resources", "climate"];

/**
 * Generate an arbitrary registered layer set with unique ids. Every essentials
 * layer is constrained to defaultVisible === true (per Requirement 3.1 and the
 * design's init contract); non-essentials may default either way.
 */
const layerSetArb: fc.Arbitrary<LayerDef[]> = fc
  .array(
    fc.record({
      id: fc.string({ minLength: 1, maxLength: 8 }),
      group: fc.oneof(
        fc.constant<LayerGroup>("essentials"),
        fc.constantFrom(...NON_ESSENTIAL_GROUPS),
      ),
      label: fc.string(),
      defaultVisible: fc.boolean(),
    }),
    { minLength: 1, maxLength: 12 },
  )
  // Ensure unique ids so register() doesn't collapse distinct layers.
  .map((defs) => {
    const seen = new Set<string>();
    const unique: LayerDef[] = [];
    for (const d of defs) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      // Essentials are visible by default.
      unique.push(
        d.group === "essentials" ? { ...d, defaultVisible: true } : d,
      );
    }
    return unique;
  })
  // Guarantee at least one essentials layer in the set.
  .filter((defs) => defs.some((d) => d.group === "essentials"));

describe("Feature: interplanetary-survival-guide-martian-map, Property 4: Essentials layers are visible by default", () => {
  it("every essentials-group layer reports isVisible === true after register", () => {
    fc.assert(
      fc.property(layerSetArb, (defs) => {
        const lm = createLayerManager(stubDataProvider);
        lm.register(defs);

        for (const def of defs) {
          if (def.group === "essentials") {
            expect(lm.isVisible(def.id)).toBe(true);
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});
